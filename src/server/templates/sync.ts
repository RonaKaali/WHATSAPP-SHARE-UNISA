import "server-only";
import type { Clock } from "@/server/adapters/clock";
import type { KirimdevClient, KirimdevFailure } from "@/server/adapters/kirimdev";
import type { SystemDb } from "@/server/system-db";
import { diffTemplates, type SyncCounts } from "@/domain/templates";

export type TemplateSyncResult =
  | ({ ok: true; accounts: number } & SyncCounts)
  | { ok: false; code: string; message: string; retryAfterSeconds?: number };

function failureMessage(f: KirimdevFailure): string {
  if (f.code === "invalid_api_key" || f.status === 401) return "API key Kirimdev ditolak. Periksa KIRIMDEV_API_KEY di Vercel.";
  if (f.status === 403) return "API key Kirimdev tidak punya izin untuk nomor ini.";
  if (f.status === 404 || f.code === "resource_not_found") return "Nomor WhatsApp (phone_number_id) tidak ditemukan di Kirimdev.";
  if (f.status === 429) return `Kirimdev membatasi permintaan. Coba lagi dalam ${f.retryAfterSeconds ?? 60} detik.`;
  if (f.code === "network_error") return "Kirimdev tidak bisa dihubungi. Periksa koneksi lalu coba lagi.";
  return `Kirimdev mengembalikan error (${f.code}). Coba lagi nanti.`;
}

/**
 * Sinkron Template untuk setiap nomor WhatsApp UNISA. Satu nomor disimpan dalam satu transaksi;
 * bila Kirimdev gagal, data lama tidak diubah.
 */
export async function syncTemplates(deps: {
  db: SystemDb;
  kirimdev: KirimdevClient;
  clock: Clock;
  /** Hanya untuk test: batasi ke nomor tertentu. */
  accountIds?: string[];
}): Promise<TemplateSyncResult> {
  const { db, kirimdev, clock } = deps;
  let query = db.schema("pesan").from("whatsapp_accounts").select("id, phone_number_id").order("created_at");
  if (deps.accountIds) query = query.in("id", deps.accountIds);
  const { data: accounts, error } = await query;
  if (error) return { ok: false, code: "db_error", message: "Daftar nomor WhatsApp gagal dimuat. Coba lagi." };
  if (accounts.length === 0) {
    return { ok: false, code: "no_account", message: "Belum ada nomor WhatsApp UNISA yang terdaftar. Lihat docs/setup-kirimdev.md langkah 2." };
  }

  const totals: SyncCounts = { added: 0, changed: 0, unavailable: 0 };
  for (const account of accounts) {
    const remote = await kirimdev.listTemplates(account.phone_number_id);
    if (!remote.ok) {
      return { ok: false, code: remote.code, message: failureMessage(remote), retryAfterSeconds: remote.retryAfterSeconds };
    }
    const { data: existing, error: loadError } = await db
      .schema("pesan").from("templates")
      .select("name, language, category, status, body_text, available")
      .eq("whatsapp_account_id", account.id);
    if (loadError) return { ok: false, code: "db_error", message: "Template tersimpan gagal dimuat. Coba lagi." };

    const { rows, counts } = diffTemplates(
      existing.map((t) => ({ name: t.name, language: t.language, category: t.category, status: t.status, bodyText: t.body_text, available: t.available })),
      remote.templates,
    );
    const { error: saveError } = await db.schema("pesan").rpc("apply_template_sync", {
      p_account_id: account.id,
      p_synced_at: clock.now().toISOString(),
      p_templates: rows.map((r) => ({
        name: r.name,
        language: r.language,
        category: r.category,
        status: r.status,
        components: r.components,
        body_text: r.bodyText,
        variable_count: r.variableCount,
        available: r.available,
      })) as never,
    });
    if (saveError) return { ok: false, code: "db_error", message: "Template gagal disimpan. Data lama tidak berubah. Coba lagi." };
    totals.added += counts.added;
    totals.changed += counts.changed;
    totals.unavailable += counts.unavailable;
  }
  return { ok: true, accounts: accounts.length, ...totals };
}
