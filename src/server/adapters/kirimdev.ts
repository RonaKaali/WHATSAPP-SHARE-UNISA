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
  | { ok: true; wamid: string | null }
  | { ok: false; code: string; message: string; retryAfterSeconds?: number; retryable: boolean };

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

export interface KirimdevClient {
  sendMessage(phoneNumberId: string, message: OutgoingMessage, idempotencyKey: string): Promise<SendResult>;
  /** Semua Template (semua status, semua halaman). Gagal → tanpa data sebagian. */
  listTemplates(phoneNumberId: string): Promise<ListTemplatesResult>;
}
