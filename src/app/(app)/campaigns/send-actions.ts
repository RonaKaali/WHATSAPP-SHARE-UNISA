"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/domain/contacts";
import { wibLocalToIso } from "@/domain/campaign-send";

export type CampaignActionResult = { ok: true; message: string } | { ok: false; message: string };

type Rpc = "pause_campaign" | "resume_campaign" | "cancel_campaign" | "unschedule_campaign";

/** Pesan error database (P0001/P0002/22023) sudah berbahasa Indonesia untuk Admin; error lain disamarkan. */
function failure(error: { code?: string; message: string }, fallback: string): CampaignActionResult {
  return { ok: false, message: ["P0001", "P0002", "22023", "42501"].includes(error.code ?? "") ? error.message : fallback };
}

async function guard(id: string): Promise<CampaignActionResult | null> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return { ok: false, message: "Hanya Admin yang bisa mengirim Kampanye." };
  if (!isUuid(id)) return { ok: false, message: "Kampanye tidak ditemukan." };
  return null;
}

function refresh(id: string) {
  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${id}`);
}

/**
 * Kirim sekarang (scheduledLocal kosong) atau jadwalkan (isian datetime-local, dibaca sebagai WIB).
 * Penerima dibekukan saat pengiriman dimulai.
 */
export async function startCampaign(id: string, scheduledLocal: string | null): Promise<CampaignActionResult> {
  const denied = await guard(id);
  if (denied) return denied;
  let scheduledAt: string | null = null;
  if (scheduledLocal && scheduledLocal.trim() !== "") {
    scheduledAt = wibLocalToIso(scheduledLocal);
    if (!scheduledAt) return { ok: false, message: "Tanggal dan jam jadwal tidak valid." };
    if (new Date(scheduledAt).getTime() <= Date.now() + 60_000) return { ok: false, message: "Jadwal harus lebih dari 1 menit dari sekarang. Untuk kirim langsung, pilih Kirim sekarang." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.schema("kampanye").rpc("start_campaign", { p_campaign_id: id, p_scheduled_at: scheduledAt });
  if (error) return failure(error, "Kampanye gagal dimulai. Coba lagi.");
  refresh(id);
  const result = data as { status: string; recipients?: number };
  return {
    ok: true,
    message: result.status === "scheduled" ? "Kampanye dijadwalkan." : `Pengiriman dimulai ke ${result.recipients ?? 0} penerima.`,
  };
}

const DONE: Record<Rpc, string> = {
  pause_campaign: "Kampanye dijeda. Pesan yang sedang dikirim tetap selesai.",
  resume_campaign: "Pengiriman dilanjutkan.",
  cancel_campaign: "Kampanye dibatalkan. Penerima yang belum dikirimi tidak akan dikirimi.",
  unschedule_campaign: "Jadwal dibatalkan. Kampanye kembali menjadi draft.",
};

async function control(id: string, rpc: Rpc): Promise<CampaignActionResult> {
  const denied = await guard(id);
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.schema("kampanye").rpc(rpc, { p_campaign_id: id });
  if (error) return failure(error, "Perubahan gagal disimpan. Coba lagi.");
  refresh(id);
  return { ok: true, message: DONE[rpc] };
}

export async function pauseCampaign(id: string) {
  return control(id, "pause_campaign");
}
export async function resumeCampaign(id: string) {
  return control(id, "resume_campaign");
}
export async function cancelCampaign(id: string) {
  return control(id, "cancel_campaign");
}
export async function unscheduleCampaign(id: string) {
  return control(id, "unschedule_campaign");
}

/** Kirim ulang penerima yang gagal sementara (dengan Idempotency-Key baru). */
export async function retryFailedRecipients(id: string): Promise<CampaignActionResult> {
  const denied = await guard(id);
  if (denied) return denied;
  const supabase = await createClient();
  const { data, error } = await supabase.schema("kampanye").rpc("retry_failed_recipients", { p_campaign_id: id });
  if (error) return failure(error, "Kirim ulang gagal dimulai. Coba lagi.");
  refresh(id);
  return { ok: true, message: `${data ?? 0} penerima dikirim ulang.` };
}
