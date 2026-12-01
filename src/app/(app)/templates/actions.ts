"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/current-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { systemClock } from "@/server/adapters/clock";
import { kirimdevFromEnv } from "@/server/adapters/kirimdev-http";
import { syncTemplates } from "@/server/templates/sync";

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
  const n = (x: number) => x.toLocaleString("id-ID");
  const drafts =
    result.submitted + result.submitFailed > 0
      ? ` Draf diajukan ke Meta: ${n(result.submitted)}${result.submitFailed ? `, gagal ${n(result.submitFailed)} (lihat alasannya di Draf Template)` : ""}.`
      : "";
  return {
    ok: true,
    message: `Sinkron selesai: ${n(result.added)} baru, ${n(result.changed)} berubah, ${n(result.unavailable)} tidak tersedia lagi.${drafts}`,
  };
}
