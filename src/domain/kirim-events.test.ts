import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { MESSAGE_TYPE_LABEL, jobBackoffSeconds, parseMessageReceived, webhookDedupeKey } from "./kirim-events";

/** Bentuk sesuai contoh di https://docs.kirimdev.com/webhooks/payloads/ (Meta passthrough). */
function received(messages: unknown[], extra: Record<string, unknown> = {}) {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA_ID",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { display_phone_number: "6222000000", phone_number_id: "PNID_UNISA" },
              contacts: [{ profile: { name: "Siti Aminah" }, wa_id: "6281234567890" }],
              messages,
              ...extra,
            },
          },
        ],
      },
    ],
    kirim: { conversation_id: "conv_1", message_id: "msg_1", media_url: null, media_status: null },
  };
}

describe("parseMessageReceived", () => {
  it("pesan teks", () => {
    const result = parseMessageReceived(received([{ from: "6281234567890", id: "wamid.A", timestamp: "1795990000", type: "text", text: { body: "Halo, mau tanya biaya" } }]));
    assert.deepEqual(result, {
      ok: true,
      messages: [
        {
          phoneNumberId: "PNID_UNISA",
          from: "6281234567890",
          profileName: "Siti Aminah",
          wamid: "wamid.A",
          type: "text",
          body: "Halo, mau tanya biaya",
          timestamp: "2026-11-29T22:06:40.000Z",
        },
      ],
    });
  });

  it("pesan non-teks: tipe disimpan, keterangan gambar dipakai sebagai isi", () => {
    const result = parseMessageReceived(
      received([
        { from: "6281234567890", id: "wamid.B", timestamp: "1795990000", type: "image", image: { caption: "Bukti transfer", mime_type: "image/jpeg", id: "MEDIA" } },
        { from: "6281234567890", id: "wamid.C", timestamp: "1795990001", type: "sticker", sticker: { id: "S" } },
      ]),
    );
    assert.ok(result.ok);
    assert.deepEqual(
      result.messages.map((m) => [m.type, m.body]),
      [
        ["image", "Bukti transfer"],
        ["sticker", null],
      ],
    );
  });

  it("nama profil cocok ke pengirim yang benar; tanpa nama → null", () => {
    const result = parseMessageReceived(received([{ from: "6289999999999", id: "wamid.D", timestamp: "1795990000", type: "text", text: { body: "x" } }]));
    assert.ok(result.ok);
    assert.equal(result.messages[0]!.profileName, null);
  });

  it("payload rusak atau tanpa pesan ditolak dengan alasan", () => {
    assert.equal(parseMessageReceived(null).ok, false);
    assert.equal(parseMessageReceived({ object: "x" }).ok, false);
    const noMessages = parseMessageReceived(received([]));
    assert.equal(noMessages.ok, false);
    const badMessage = parseMessageReceived(received([{ from: "62812", type: "text" }]));
    assert.equal(badMessage.ok, false);
  });
});

describe("webhookDedupeKey", () => {
  it("message.received memakai ID event", () => {
    assert.equal(webhookDedupeKey("message.received", "wamid.A", {}), "message.received:wamid.A");
  });

  it("message.status membedakan sent/delivered/read untuk wamid yang sama", () => {
    const status = (s: string) => ({ entry: [{ changes: [{ value: { statuses: [{ id: "wamid.A", status: s }] } }] }] });
    const sent = webhookDedupeKey("message.status", "wamid.A", status("sent"));
    const read = webhookDedupeKey("message.status", "wamid.A", status("read"));
    assert.notEqual(sent, read);
    assert.equal(read, "message.status:wamid.A:read");
  });
});

describe("jobBackoffSeconds", () => {
  it("naik bertahap dan dibatasi 15 menit", () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 10].map(jobBackoffSeconds), [10, 30, 90, 270, 810, 900, 900]);
  });
});

describe("MESSAGE_TYPE_LABEL", () => {
  it("penanda jelas untuk pesan non-teks", () => {
    assert.equal(MESSAGE_TYPE_LABEL.image, "Gambar");
    assert.equal(MESSAGE_TYPE_LABEL.audio, "Pesan suara");
  });
});

describe("parseMessageStatuses", () => {
  it("membaca wamid, status, dan kode error pertama", async () => {
    const { parseMessageStatuses } = await import("./kirim-events");
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [
                  { id: "wamid.A", status: "delivered", timestamp: "1" },
                  { id: "wamid.B", status: "failed", errors: [{ code: 131047, title: "Re-engagement message" }] },
                  { status: "read" },
                ],
              },
            },
          ],
        },
      ],
    };
    assert.deepEqual(parseMessageStatuses(payload), [
      { wamid: "wamid.A", status: "delivered", errorCode: null },
      { wamid: "wamid.B", status: "failed", errorCode: "131047" },
    ]);
    assert.deepEqual(parseMessageStatuses(null), []);
  });
});
