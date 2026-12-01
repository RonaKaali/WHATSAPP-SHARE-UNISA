/**
 * Batas integrasi dengan Kirimdev (WhatsApp Cloud API). Implementasi sungguhan dibuat di fase
 * yang membutuhkannya; logika bisnis hanya bergantung pada interface ini.
 */
export type TemplateComponentParameter = { type: "text"; text: string };

export type OutgoingMessage =
  | { type: "text"; to: string; body: string }
  | {
      type: "template";
      to: string;
      templateName: string;
      language: string;
      bodyParameters: readonly string[];
    };

export type SendResult =
  /** `providerId`: ID Kirimdev (`msg_…`). `wamid`: ID WhatsApp bila respons memuatnya (ADR 0006). */
  | { ok: true; wamid: string | null; providerId: string | null }
  | { ok: false; code: string; message: string; status?: number; retryAfterSeconds?: number; retryable: boolean };

export type RemoteTemplate = {
  name: string;
  language: string;
  category: string | null;
  status: string;
  components: unknown;
  content?: unknown;
};

export type KirimdevFailure = {
  ok: false;
  /** Kode error Kirimdev (mis. `invalid_api_key`, `rate_limit_exceeded`) atau `network_error`. */
  code: string;
  message: string;
  status?: number;
  retryAfterSeconds?: number;
};

export type ListTemplatesResult = { ok: true; templates: RemoteTemplate[] } | KirimdevFailure;

/** Template baru untuk diajukan ke Meta lewat Kirimdev (bentuk `components` mengikuti Meta). */
export type NewTemplate = { name: string; language: string; category: "MARKETING" | "UTILITY"; components: unknown[] };
/** `alreadyExists`: nama+bahasa sudah ada di Kirimdev (409), dianggap sudah diajukan. */
export type CreateTemplateResult = { ok: true; status: string; alreadyExists: boolean } | KirimdevFailure;

export interface KirimdevClient {
  sendMessage(phoneNumberId: string, message: OutgoingMessage, idempotencyKey: string): Promise<SendResult>;
  /** Semua Template (semua status, semua halaman). Gagal → tanpa data sebagian. */
  listTemplates(phoneNumberId: string): Promise<ListTemplatesResult>;
  /** Ajukan Template baru ke Meta (POST /{phone_number_id}/templates). */
  createTemplate(phoneNumberId: string, template: NewTemplate): Promise<CreateTemplateResult>;
}
