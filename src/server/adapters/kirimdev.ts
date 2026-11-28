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
  category: string;
  status: string;
  components: unknown;
};

export interface KirimdevClient {
  sendMessage(phoneNumberId: string, message: OutgoingMessage, idempotencyKey: string): Promise<SendResult>;
  listTemplates(phoneNumberId: string): Promise<RemoteTemplate[]>;
}
