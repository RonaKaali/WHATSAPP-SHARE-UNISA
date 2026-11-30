import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { MESSAGE_STATUSES, nextMessageStatus, type MessageStatus } from "./message-status";

const apply = (events: MessageStatus[], start: MessageStatus | null = "pending") => events.reduce<MessageStatus>((s, e) => nextMessageStatus(s, e), start ?? "pending");

describe("nextMessageStatus", () => {
  it("maju: pending → sent → delivered → read", () => {
    assert.equal(apply(["sent", "delivered", "read"]), "read");
  });

  it("tidak mundur bila event datang terbalik", () => {
    assert.equal(apply(["read", "delivered", "sent"]), "read");
    assert.equal(apply(["delivered", "sent"]), "delivered");
  });

  it("failed hanya dari pending/sent; pesan yang sudah diterima tidak bisa menjadi gagal", () => {
    assert.equal(apply(["sent", "failed"]), "failed");
    assert.equal(apply(["delivered", "failed"]), "delivered");
    assert.equal(apply(["failed", "sent"]), "failed");
    assert.equal(apply(["failed", "read"]), "read");
  });

  it("semua urutan acak dari sent/delivered/read berakhir di read", () => {
    const events: MessageStatus[] = ["sent", "delivered", "read"];
    const permutations = (xs: MessageStatus[]): MessageStatus[][] =>
      xs.length <= 1 ? [xs] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
    for (const order of permutations(events)) assert.equal(apply(order), "read", order.join(","));
  });

  it("status awal kosong menerima apa pun; status sama tidak berubah", () => {
    for (const s of MESSAGE_STATUSES) {
      assert.equal(nextMessageStatus(null, s), s);
      assert.equal(nextMessageStatus(s, s), s);
    }
  });
});
