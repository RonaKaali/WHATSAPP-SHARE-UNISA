/**
 * Membaca event webhook Kirimdev. Event `message.received` dan `message.status` memakai format Meta
 * (passthrough): `entry[].changes[].value`. Jenis event dibaca dari header `X-Kirim-Event`.
 * Lihat https://docs.kirimdev.com/webhooks/payloads/
 */

export type InboundMessage = {
  /** phone_number_id nomor WhatsApp UNISA yang menerima pesan. */
  phoneNumberId: string;
  /** Nomor pengirim seperti dikirim WhatsApp, mis. "6281234567890". */
  from: string;
  profileName: string | null;
  wamid: string;
  type: string;
  /** Isi teks, atau keterangan media; null bila tidak ada teks. */
  body: string | null;
  /** ISO UTC dari `timestamp` (detik Unix). */
  timestamp: string;
};

export const MESSAGE_TYPE_LABEL: Record<string, string> = {
  text: "Teks",
  image: "Gambar",
  video: "Video",
  audio: "Pesan suara",
  document: "Dokumen",
  sticker: "Stiker",
  location: "Lokasi",
  contacts: "Kontak",
  button: "Tombol",
  interactive: "Pilihan",
  reaction: "Reaksi",
  unsupported: "Tidak didukung",
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function messageBody(message: Obj, type: string): string | null {
  if (type === "text" && isObj(message.text)) return str(message.text.body);
  const media = message[type];
  if (isObj(media)) return str(media.caption);
  if (type === "button" && isObj(message.button)) return str(message.button.text);
  if (type === "reaction" && isObj(message.reaction)) return str(message.reaction.emoji);
  return null;
}

export function parseMessageReceived(payload: unknown): { ok: true; messages: InboundMessage[] } | { ok: false; error: string } {
  if (!isObj(payload)) return { ok: false, error: "Payload bukan objek JSON." };
  const messages: InboundMessage[] = [];
  for (const entry of arr(payload.entry)) {
    if (!isObj(entry)) continue;
    for (const change of arr(entry.changes)) {
      if (!isObj(change) || !isObj(change.value)) continue;
      const value = change.value;
      const phoneNumberId = isObj(value.metadata) ? str(value.metadata.phone_number_id) : null;
      if (!phoneNumberId) return { ok: false, error: "metadata.phone_number_id tidak ada." };
      const names = new Map<string, string>();
      for (const c of arr(value.contacts)) {
        if (isObj(c) && str(c.wa_id) && isObj(c.profile) && str(c.profile.name)) names.set(c.wa_id as string, c.profile.name as string);
      }
      for (const m of arr(value.messages)) {
        if (!isObj(m)) return { ok: false, error: "Format pesan tidak dikenal." };
        const from = str(m.from);
        const wamid = str(m.id);
        const type = str(m.type);
        const seconds = Number(m.timestamp);
        if (!from || !wamid || !type || !Number.isFinite(seconds) || seconds <= 0) {
          return { ok: false, error: "Pesan tanpa from, id, type, atau timestamp." };
        }
        messages.push({
          phoneNumberId,
          from,
          profileName: names.get(from) ?? null,
          wamid,
          type,
          body: messageBody(m, type),
          timestamp: new Date(seconds * 1000).toISOString(),
        });
      }
    }
  }
  if (messages.length === 0) return { ok: false, error: "Tidak ada pesan di dalam event." };
  return { ok: true, messages };
}

/**
 * Kunci anti-duplikat event. Untuk event Meta, `X-Kirim-Event-Id` berisi wamid, sehingga status
 * sent/delivered/read untuk pesan yang sama memakai ID yang sama; status ikut dimasukkan ke kunci.
 */
export function webhookDedupeKey(eventType: string, eventId: string, payload: unknown): string {
  if (eventType === "message.status" && isObj(payload)) {
    const statuses = arr(payload.entry)
      .flatMap((e) => (isObj(e) ? arr(e.changes) : []))
      .flatMap((c) => (isObj(c) && isObj(c.value) ? arr(c.value.statuses) : []))
      .map((s) => (isObj(s) ? str(s.status) : null))
      .filter(Boolean);
    if (statuses.length > 0) return `${eventType}:${eventId}:${statuses.join(",")}`;
  }
  return `${eventType}:${eventId}`;
}

/** Jeda sebelum percobaan berikutnya: 10 d, 30 d, 90 d, … maksimal 15 menit. */
export function jobBackoffSeconds(attempt: number): number {
  return Math.min(10 * 3 ** Math.max(attempt - 1, 0), 900);
}

export type StatusUpdate = { wamid: string; status: string; errorCode: string | null };

/** Event `message.status` (format Meta): `value.statuses[]` dengan id (wamid), status, dan errors. */
export function parseMessageStatuses(payload: unknown): StatusUpdate[] {
  if (!isObj(payload)) return [];
  const updates: StatusUpdate[] = [];
  for (const entry of arr(payload.entry)) {
    if (!isObj(entry)) continue;
    for (const change of arr(entry.changes)) {
      if (!isObj(change) || !isObj(change.value)) continue;
      for (const s of arr(change.value.statuses)) {
        if (!isObj(s)) continue;
        const wamid = str(s.id);
        const status = str(s.status);
        if (!wamid || !status) continue;
        const firstError = arr(s.errors).find(isObj);
        const code = firstError ? (str(firstError.code) ?? (typeof firstError.code === "number" ? String(firstError.code) : null)) : null;
        updates.push({ wamid, status, errorCode: code });
      }
    }
  }
  return updates;
}

/**
 * Event Kirimdev `message.sent` (ADR 0006): ID Kirimdev pesan (`data.message.id`, `msg_…`) dan wamid
 * (`data.message.provider_id`). null bila salah satunya tidak ada.
 */
export function parseMessageSent(payload: unknown): { providerId: string; wamid: string } | null {
  if (!isObj(payload) || !isObj(payload.data) || !isObj(payload.data.message)) return null;
  const providerId = str(payload.data.message.id);
  const wamid = str(payload.data.message.provider_id);
  return providerId && wamid ? { providerId, wamid } : null;
}
