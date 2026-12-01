"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { systemClock } from "@/server/adapters/clock";
import { kirimdevFromEnv } from "@/server/adapters/kirimdev-http";
import { deliverOutboundMessage, type DeliveryOutcome } from "@/server/inbox/send";
import { isUuid, type ContactType } from "@/domain/contacts";
import { fillTemplate, templateParamsError } from "@/domain/templates";
import { sendErrorText } from "@/domain/message-status";

export type InboxActionResult = { ok: true; message?: string } | { ok: false; message: string };

const NOT_FOUND: InboxActionResult = { ok: false, message: "Percakapan tidak ditemukan." };

function refresh(conversationId: string) {
  revalidatePath("/inbox", "layout");
  revalidatePath(`/inbox/${conversationId}`);
}

/** Pesan error dari fungsi database (sudah berbahasa Indonesia) atau pesan umum. */
function dbError(error: { code?: string; message: string } | null, fallback: string): InboxActionResult {
  if (!error) return { ok: true };
  if (error.code === "P0001" || error.code === "42501" || error.code === "22023" || error.code === "P0002") return { ok: false, message: error.message };
  return { ok: false, message: fallback };
}

async function rpc(name: "claim_conversation" | "resolve_conversation" | "return_to_ai", conversationId: string, fallback: string) {
  await getCurrentUser();
  if (!isUuid(conversationId)) return NOT_FOUND;
  const supabase = await createClient();
  const { error } = await supabase.schema("pesan").rpc(name, { p_conversation_id: conversationId });
  refresh(conversationId);
  return dbError(error, fallback);
}

export async function claimConversation(conversationId: string): Promise<InboxActionResult> {
  return rpc("claim_conversation", conversationId, "Percakapan gagal diambil. Coba lagi.");
}

export async function resolveConversation(conversationId: string): Promise<InboxActionResult> {
  return rpc("resolve_conversation", conversationId, "Percakapan gagal diselesaikan. Coba lagi.");
}

export async function returnToAi(conversationId: string): Promise<InboxActionResult> {
  return rpc("return_to_ai", conversationId, "Percakapan gagal dikembalikan ke Mode AI. Coba lagi.");
}

export async function handoverToStaff(conversationId: string, reason: string): Promise<InboxActionResult> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return { ok: false, message: "Hanya Admin yang bisa mengalihkan Percakapan." };
  if (!isUuid(conversationId)) return NOT_FOUND;
  const supabase = await createClient();
  const { error } = await supabase.schema("pesan").rpc("handover_to_staff", { p_conversation_id: conversationId, p_reason: reason.trim() || "Dialihkan Admin" });
  refresh(conversationId);
  return dbError(error, "Percakapan gagal dialihkan. Coba lagi.");
}

function outcomeResult(outcome: DeliveryOutcome): InboxActionResult {
  if (outcome.status === "sent") return { ok: true };
  if (outcome.status === "retrying") return { ok: true, message: "Kirimdev sedang sibuk. Pesan dikirim otomatis sebentar lagi." };
  if (outcome.status === "failed") return { ok: false, message: sendErrorText(outcome.code) };
  return { ok: true };
}

async function deliver(messageId: string, conversationId: string): Promise<InboxActionResult> {
  const outcome = await deliverOutboundMessage({ db: createAdminClient(), kirimdev: kirimdevFromEnv(), clock: systemClock, messageId });
  refresh(conversationId);
  return outcomeResult(outcome);
}

/** Balasan bebas (hanya saat Jendela Layanan terbuka): disimpan dulu, lalu dikirim. */
export async function sendReply(conversationId: string, text: string): Promise<InboxActionResult> {
  await getCurrentUser();
  if (!isUuid(conversationId)) return NOT_FOUND;
  const body = text.trim();
  if (body === "") return { ok: false, message: "Tulis pesan dulu." };
  if (body.length > 4096) return { ok: false, message: "Pesan maksimal 4.096 karakter." };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("pesan").rpc("queue_outbound_message", { p_conversation_id: conversationId, p_type: "text", p_body: body, p_payload: { text: body } });
  if (error) return dbError(error, "Pesan gagal disimpan. Coba lagi.");
  return deliver((data as { message_id: string }).message_id, conversationId);
}

/** Kirim Template (bisa kapan saja, termasuk saat Jendela Layanan tertutup). */
export async function sendTemplate(conversationId: string, templateId: string, params: string[]): Promise<InboxActionResult> {
  await getCurrentUser();
  if (!isUuid(conversationId) || !isUuid(templateId)) return NOT_FOUND;
  const supabase = await createClient();
  const { data: conv } = await supabase.schema("pesan").from("conversations").select("whatsapp_account_id").eq("id", conversationId).maybeSingle();
  if (!conv) return NOT_FOUND;
  const { data: tpl } = await supabase
    .schema("pesan").from("templates")
    .select("name, language, body_text, variable_count, available, whatsapp_account_id")
    .eq("id", templateId)
    .maybeSingle();
  if (!tpl || !tpl.available || tpl.whatsapp_account_id !== conv.whatsapp_account_id) {
    return { ok: false, message: "Template tidak tersedia. Sinkron ulang Template di menu Template." };
  }
  const clean = params.map((p) => p.trim());
  const paramError = templateParamsError(tpl.variable_count, clean);
  if (paramError) return { ok: false, message: paramError };

  const { data, error } = await supabase.schema("pesan").rpc("queue_outbound_message", {
    p_conversation_id: conversationId,
    p_type: "template",
    p_body: fillTemplate(tpl.body_text, clean) || tpl.name,
    p_payload: { template_name: tpl.name, language: tpl.language, params: clean },
  });
  if (error) return dbError(error, "Template gagal disimpan. Coba lagi.");
  return deliver((data as { message_id: string }).message_id, conversationId);
}

/** Kirim ulang pesan gagal dengan Idempotency-Key baru. */
export async function resendMessage(messageId: string, conversationId: string): Promise<InboxActionResult> {
  await getCurrentUser();
  if (!isUuid(messageId) || !isUuid(conversationId)) return NOT_FOUND;
  const supabase = await createClient();
  const { error } = await supabase.schema("pesan").rpc("prepare_resend", { p_message_id: messageId });
  if (error) return dbError(error, "Pesan gagal dikirim ulang. Coba lagi.");
  return deliver(messageId, conversationId);
}

/** Staf CS menentukan jenis Kontak Belum Dikenal dari panel profil. */
export async function setContactType(contactId: string, conversationId: string, contactType: ContactType): Promise<InboxActionResult> {
  await getCurrentUser();
  if (!isUuid(contactId) || !isUuid(conversationId)) return NOT_FOUND;
  if (contactType !== "calon_mahasiswa" && contactType !== "mahasiswa_baru") return { ok: false, message: "Pilih Calon Mahasiswa atau Mahasiswa Baru." };
  const supabase = await createClient();
  const { error } = await supabase.schema("kontak").from("contacts").update({ contact_type: contactType }).eq("id", contactId);
  refresh(conversationId);
  revalidatePath("/contacts");
  return error ? { ok: false, message: "Jenis Kontak gagal disimpan. Coba lagi." } : { ok: true };
}
