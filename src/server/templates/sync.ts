import "server-only";
import type { Clock } from "@/server/adapters/clock";
import type { KirimdevClient, KirimdevFailure } from "@/server/adapters/kirimdev";
import type { SystemDb } from "@/server/system-db";
import { diffTemplates, templateDraftComponents, templateDraftProblems, type SyncCounts } from "@/domain/templates";

/** Hasil pengajuan draf Template ke Kirimdev/Meta pada satu sinkron. */
export type DraftSubmitCounts = { submitted: number; submitFailed: number };

export type TemplateSyncResult =
  | ({ ok: true; accounts: number } & SyncCounts & DraftSubmitCounts)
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
  /** Hanya untuk test: batasi ke nomor tertentu. Draf yang belum punya nomor tidak disentuh kecuali disebut di draftNames. */
  accountIds?: string[];
  /** Hanya untuk test: draf yang boleh diajukan (database dipakai bersama). */
  draftNames?: string[];
}): Promise<TemplateSyncResult> {
  const { db, kirimdev, clock } = deps;
  let query = db.schema("pesan").from("whatsapp_accounts").select("id, phone_number_id").order("created_at");
  if (deps.accountIds) query = query.in("id", deps.accountIds);
  const { data: accounts, error } = await query;
  if (error) return { ok: false, code: "db_error", message: "Daftar nomor WhatsApp gagal dimuat. Coba lagi." };
  if (accounts.length === 0) {
    return { ok: false, code: "no_account", message: "Belum ada nomor WhatsApp UNISA yang terdaftar. Lihat docs/setup-kirimdev.md langkah 2." };
  }

  const totals: SyncCounts & DraftSubmitCounts = { added: 0, changed: 0, unavailable: 0, submitted: 0, submitFailed: 0 };
  for (const [index, account] of accounts.entries()) {
    // Draf yang belum diajukan diajukan ke nomor pertama; draf milik nomor ini yang gagal dicoba lagi.
    const drafts = await submitDrafts({
      db,
      kirimdev,
      clock,
      accountId: account.id,
      phoneNumberId: account.phone_number_id,
      includeUnassigned: index === 0 && (!deps.accountIds || Boolean(deps.draftNames)),
      names: deps.draftNames,
    });
    if (!drafts.ok) return drafts;
    totals.submitted += drafts.submitted;
    totals.submitFailed += drafts.submitFailed;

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

/**
 * Ajukan draf Template (status draft/failed) ke Kirimdev. Draf yang melanggar aturan Meta tidak dikirim dan
 * ditandai failed dengan alasannya. Kirimdev tidak bisa dihubungi / API key salah → seluruh sinkron gagal
 * tanpa mengubah draf.
 */
async function submitDrafts(deps: {
  db: SystemDb;
  kirimdev: KirimdevClient;
  clock: Clock;
  accountId: string;
  phoneNumberId: string;
  includeUnassigned: boolean;
  names?: string[];
}): Promise<({ ok: true } & DraftSubmitCounts) | { ok: false; code: string; message: string; retryAfterSeconds?: number }> {
  const { db, kirimdev, clock } = deps;
  const owner = deps.includeUnassigned ? `whatsapp_account_id.is.null,whatsapp_account_id.eq.${deps.accountId}` : `whatsapp_account_id.eq.${deps.accountId}`;
  let query = db
    .schema("pesan").from("template_drafts")
    .select("id, name, language, category, body_text, footer_text, body_examples")
    .in("status", ["draft", "failed"])
    .or(owner)
    .order("created_at");
  if (deps.names) query = query.in("name", deps.names);
  const { data: drafts, error } = await query;
  if (error) return { ok: false, code: "db_error", message: "Draf Template gagal dimuat. Coba lagi." };

  const counts: DraftSubmitCounts = { submitted: 0, submitFailed: 0 };
  for (const d of drafts) {
    const draft = {
      name: d.name,
      language: d.language,
      category: d.category === "UTILITY" ? ("UTILITY" as const) : ("MARKETING" as const),
      bodyText: d.body_text,
      footerText: d.footer_text,
      bodyExamples: d.body_examples,
    };
    const problems = templateDraftProblems(draft);
    const now = clock.now().toISOString();
    if (problems.length > 0) {
      await db.schema("pesan").from("template_drafts").update({ status: "failed", submit_error: problems.join(" ").slice(0, 500) }).eq("id", d.id);
      counts.submitFailed++;
      continue;
    }
    const result = await kirimdev.createTemplate(deps.phoneNumberId, {
      name: draft.name,
      language: draft.language,
      category: draft.category,
      components: templateDraftComponents(draft),
    });
    if (result.ok) {
      const { error: saveError } = await db
        .schema("pesan").from("template_drafts")
        .update({ status: "submitted", submit_error: null, submitted_at: now, whatsapp_account_id: deps.accountId })
        .eq("id", d.id);
      if (saveError) return { ok: false, code: "db_error", message: "Status draf Template gagal disimpan. Coba lagi." };
      counts.submitted++;
      continue;
    }
    // Masalah koneksi/izin berlaku untuk semua draf: hentikan sinkron, draf tetap seperti semula.
    if (result.code === "network_error" || result.status === 401 || result.status === 403 || result.status === 429 || (result.status ?? 0) >= 500) {
      return { ok: false, code: result.code, message: failureMessage(result), retryAfterSeconds: result.retryAfterSeconds };
    }
    await db
      .schema("pesan").from("template_drafts")
      .update({ status: "failed", submit_error: `Ditolak saat diajukan (${result.code}): ${result.message}`.slice(0, 500), whatsapp_account_id: deps.accountId })
      .eq("id", d.id);
    counts.submitFailed++;
  }
  return { ok: true, ...counts };
}
