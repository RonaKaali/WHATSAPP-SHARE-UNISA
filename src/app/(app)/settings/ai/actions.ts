"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { parseAiSettingsForm } from "@/domain/ai-settings";

export type AiSettingsState = {
  result: { ok: true; message: string } | { ok: false; error: string; field: string } | null;
  /** Isian yang dikirim, dipakai lagi saat ditolak agar ketikan Admin tidak hilang. */
  submitted?: Record<string, string | boolean>;
};

const FIELDS = [
  "model",
  "confidence_threshold",
  "style_instructions",
  "registration_url",
  "stop_keywords",
  "stop_confirmation_text",
  "debounce_seconds",
  "attribution_days",
  "send_rate_per_minute",
  "daily_recipient_warning",
] as const;

export async function saveAiSettings(_prev: AiSettingsState, formData: FormData): Promise<AiSettingsState> {
  await requireAdmin();
  const form: Record<string, string | boolean> = { auto_reply_enabled: formData.get("auto_reply_enabled") === "on" };
  for (const f of FIELDS) {
    const v = formData.get(f);
    form[f] = typeof v === "string" ? v : "";
  }
  const parsed = parseAiSettingsForm(form);
  if (!parsed.ok) return { result: parsed, submitted: form };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").from("ai_settings").update(parsed.value).eq("id", true).select("id");
  if (error || !data?.length) return { result: { ok: false, error: "Pengaturan gagal disimpan. Coba lagi.", field: "" }, submitted: form };
  revalidatePath("/settings/ai", "layout");
  return { result: { ok: true, message: "Pengaturan AI disimpan." } };
}
