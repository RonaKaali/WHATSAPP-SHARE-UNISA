"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/current-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { systemClock } from "@/server/adapters/clock";
import { kirimdevFromEnv } from "@/server/adapters/kirimdev-http";
import { syncTemplates } from "@/server/templates/sync";
import { getFormat, getT } from "@/i18n/server";

export type SyncNowResult = { ok: true; message: string } | { ok: false; message: string };

/** Tombol "Sinkron sekarang" (Admin). Menulis lewat sistem karena tabel templates hanya diisi sinkron. */
export async function syncTemplatesNow(): Promise<SyncNowResult> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return { ok: false, message: "Hanya Admin yang bisa menyinkronkan Template." };
  const kirimdev = kirimdevFromEnv();
  if (!kirimdev) return { ok: false, message: "API key Kirimdev belum dipasang (KIRIMDEV_API_KEY di Vercel). Lihat docs/kebutuhan-dari-atasan.md." };

  const result = await syncTemplates({ db: createAdminClient(), kirimdev, clock: systemClock });
  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath("/templates");
  const t = await getT();
  const { number: n } = await getFormat();
  const drafts =
    result.submitted + result.submitFailed > 0
      ? ` ${
          result.submitFailed
            ? t("Draf diajukan ke Meta: {ok}, gagal {failed} (lihat alasannya di Draf Template).", { ok: n(result.submitted), failed: n(result.submitFailed) })
            : t("Draf diajukan ke Meta: {ok}.", { ok: n(result.submitted) })
        }`
      : "";
  return {
    ok: true,
    message: t("Sinkron selesai: {added} baru, {changed} berubah, {gone} tidak tersedia lagi.", { added: n(result.added), changed: n(result.changed), gone: n(result.unavailable) }) + drafts,
  };
}
