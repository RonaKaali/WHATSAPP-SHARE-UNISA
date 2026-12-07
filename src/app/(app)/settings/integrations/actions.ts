"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { kirimdevFromEnv } from "@/server/adapters/kirimdev-http";
import { openRouterFromEnv } from "@/server/adapters/openrouter-http";

export type ActionResult = { ok: boolean; message: string; vars?: Record<string, string | number> };

/** Uji API key Kirimdev dengan membaca daftar Template nomor WhatsApp pertama (tidak mengirim pesan). */
export async function testKirimdev(): Promise<ActionResult> {
  await requireAdmin();
  const client = kirimdevFromEnv();
  if (!client) return { ok: false, message: "API key Kirimdev belum dipasang di Vercel." };
  const supabase = await createClient();
  const { data: account } = await supabase.schema("pesan").from("whatsapp_accounts").select("phone_number_id").order("created_at").limit(1).maybeSingle();
  if (!account) return { ok: false, message: "Daftarkan nomor WhatsApp dulu, lalu uji lagi." };
  const r = await client.listTemplates(account.phone_number_id);
  if (!r.ok) return { ok: false, message: "Kirimdev menolak: {pesan}", vars: { pesan: r.message } };
  return { ok: true, message: "API key Kirimdev berfungsi. {n} Template terbaca.", vars: { n: r.templates.length } };
}

/** Uji API key OpenRouter (GET /key, tidak memakai kredit). */
export async function testOpenRouter(): Promise<ActionResult> {
  await requireAdmin();
  const client = openRouterFromEnv();
  if (!client) return { ok: false, message: "API key OpenRouter belum dipasang di Vercel." };
  const r = await client.checkKey();
  if (!r.ok) return { ok: false, message: r.message };
  if (r.limitRemaining !== null) return { ok: true, message: "API key OpenRouter berfungsi. Sisa batas: US${sisa}.", vars: { sisa: r.limitRemaining.toFixed(2) } };
  return { ok: true, message: "API key OpenRouter berfungsi." };
}

export async function reprocessWebhookEvent(id: number): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, message: "Event tidak dikenal." };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").rpc("reprocess_webhook_event", { p_id: id });
  if (error) return { ok: false, message: "Event gagal dijadwalkan ulang. Coba lagi." };
  revalidatePath("/settings/integrations");
  return data
    ? { ok: true, message: "Event dijadwalkan untuk diproses ulang." }
    : { ok: false, message: "Hanya event Gagal atau Diabaikan yang bisa diproses ulang." };
}

export async function saveWebhookAlertHours(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const raw = String(formData.get("webhook_alert_hours") ?? "").trim();
  const hours = Number(raw);
  if (!/^\d+$/.test(raw) || hours < 1 || hours > 168) return { ok: false, message: "Isi 1 sampai 168 jam." };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").from("ai_settings").update({ webhook_alert_hours: hours }).eq("id", true).select("id");
  if (error || !data?.length) return { ok: false, message: "Pengaturan gagal disimpan. Coba lagi." };
  revalidatePath("/settings/integrations");
  revalidatePath("/dashboard");
  return { ok: true, message: "Ambang peringatan disimpan." };
}
