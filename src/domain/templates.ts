/** Template WhatsApp dari Kirimdev: isi, jumlah variabel, dan perbandingan hasil sinkron. */
import type { RemoteTemplate } from "@/server/adapters/kirimdev";

export const TEMPLATE_CATEGORY_LABEL: Record<string, string> = {
  MARKETING: "Marketing",
  UTILITY: "Utility",
  AUTHENTICATION: "Autentikasi",
};

export const TEMPLATE_STATUS_LABEL: Record<string, string> = {
  approved: "Disetujui",
  pending: "Menunggu persetujuan",
  rejected: "Ditolak",
};

/**
 * Jumlah parameter body yang harus dikirim: nomor placeholder `{{n}}` tertinggi.
 * `{{1}}` berulang dihitung sekali; `{{1}} {{3}}` berarti 3 parameter.
 */
export function countTemplateVariables(body: string | null): number {
  if (!body) return 0;
  let max = 0;
  for (const m of body.matchAll(/\{\{\s*(\d{1,3})\s*\}\}/g)) max = Math.max(max, Number(m[1]));
  return max;
}

/** Teks komponen BODY (format Meta), atau `content` bila Kirimdev mengirimnya. */
export function templateBodyText(components: unknown, content: unknown): string | null {
  if (Array.isArray(components)) {
    for (const c of components) {
      if (c && typeof c === "object" && String((c as { type?: unknown }).type).toLowerCase() === "body") {
        const text = (c as { text?: unknown }).text;
        if (typeof text === "string") return text;
      }
    }
  }
  return typeof content === "string" && content.trim() !== "" ? content : null;
}

export type StoredTemplate = {
  name: string;
  language: string;
  category: string | null;
  status: string;
  bodyText: string | null;
  available: boolean;
};

export type TemplateRow = {
  name: string;
  language: string;
  category: string | null;
  status: string;
  components: unknown;
  bodyText: string | null;
  variableCount: number;
  available: boolean;
};

export type SyncCounts = { added: number; changed: number; unavailable: number };

const key = (t: { name: string; language: string }) => `${t.name}\u0000${t.language}`;

/**
 * Membandingkan Template tersimpan dengan daftar dari Kirimdev. `rows` berisi semua Template dari Kirimdev
 * untuk disimpan; Template tersimpan yang tidak ada di daftar ditandai tidak tersedia oleh database.
 */
export function diffTemplates(existing: StoredTemplate[], remote: RemoteTemplate[]): { rows: TemplateRow[]; counts: SyncCounts } {
  const before = new Map(existing.map((t) => [key(t), t]));
  const counts: SyncCounts = { added: 0, changed: 0, unavailable: 0 };
  const seen = new Set<string>();
  const rows: TemplateRow[] = [];

  for (const r of remote) {
    const k = key(r);
    if (seen.has(k)) continue;
    seen.add(k);
    const bodyText = templateBodyText(r.components, r.content);
    const row: TemplateRow = {
      name: r.name,
      language: r.language,
      category: r.category,
      status: r.status,
      components: r.components ?? null,
      bodyText,
      variableCount: countTemplateVariables(bodyText),
      available: r.status === "approved",
    };
    rows.push(row);
    const old = before.get(k);
    if (!old) {
      counts.added++;
    } else if (old.available && !row.available) {
      counts.unavailable++;
    } else if (old.status !== row.status || old.category !== row.category || old.bodyText !== row.bodyText || old.available !== row.available) {
      counts.changed++;
    }
  }
  for (const old of existing) {
    if (old.available && !seen.has(key(old))) counts.unavailable++;
  }
  return { rows, counts };
}

export const TEMPLATE_PARAM_MAX = 1024;

/** Isi `{{n}}` dengan parameter ke-n (1-based); dipakai untuk pratinjau dan teks pesan tersimpan. */
export function fillTemplate(body: string | null, params: readonly string[]): string {
  return (body ?? "").replace(/\{\{\s*(\d{1,3})\s*\}\}/g, (whole, n: string) => params[Number(n) - 1] ?? whole);
}

/** Validasi isian variabel Template sebelum dikirim. */
export function templateParamsError(variableCount: number, params: readonly string[]): string | null {
  if (params.length !== variableCount) return `Template ini butuh ${variableCount} isian.`;
  for (let i = 0; i < params.length; i++) {
    const v = params[i]!.trim();
    if (v === "") return `Isian {{${i + 1}}} masih kosong.`;
    if (v.length > TEMPLATE_PARAM_MAX) return `Isian {{${i + 1}}} terlalu panjang.`;
    if (/[\n\t]| {5,}/.test(params[i]!)) return `Isian {{${i + 1}}} tidak boleh berisi baris baru, tab, atau lebih dari 4 spasi berturut-turut.`;
  }
  return null;
}

export type TemplateDraft = { name: string; language: string; category: "MARKETING" | "UTILITY"; bodyText: string; footerText: string | null; bodyExamples: readonly string[] };

/**
 * Masalah draf yang akan membuat Meta menolak pengajuan. Kosong = siap diajukan.
 * Aturan Meta: variabel {{1}}…{{n}} berurutan, tidak di awal/akhir isi, tidak berdampingan, ada contoh tiap variabel.
 */
export function templateDraftProblems(d: TemplateDraft): string[] {
  const problems: string[] = [];
  if (!/^[a-z0-9_]{1,512}$/.test(d.name)) problems.push("Nama hanya boleh huruf kecil, angka, dan garis bawah.");
  const body = d.bodyText.trim();
  if (body.length === 0 || body.length > 1024) problems.push("Isi harus 1–1.024 karakter.");
  const numbers = [...body.matchAll(/\{\{\s*(\d{1,3})\s*\}\}/g)].map((m) => Number(m[1]));
  const distinct = [...new Set(numbers)].sort((a, b) => a - b);
  if (distinct.some((n, i) => n !== i + 1)) problems.push("Variabel harus berurutan mulai {{1}}.");
  if (/^\{\{\s*\d+\s*\}\}/.test(body) || /\{\{\s*\d+\s*\}\}[.!?]?$/.test(body)) problems.push("Isi tidak boleh diawali atau diakhiri variabel.");
  if (/\}\}\s*\{\{/.test(body)) problems.push("Dua variabel tidak boleh berdampingan.");
  if (d.bodyExamples.length !== distinct.length || d.bodyExamples.some((e) => e.trim() === "")) problems.push(`Isi contoh untuk ${distinct.length} variabel.`);
  if (d.footerText !== null && (d.footerText.length > 60 || /\{\{/.test(d.footerText))) problems.push("Footer paling panjang 60 karakter dan tanpa variabel.");
  return problems;
}

/** Komponen Template dalam bentuk Meta untuk POST /{phone_number_id}/templates. */
export function templateDraftComponents(d: TemplateDraft): unknown[] {
  const body: Record<string, unknown> = { type: "BODY", text: d.bodyText.trim() };
  if (d.bodyExamples.length > 0) body.example = { body_text: [d.bodyExamples.map((e) => e.trim())] };
  return d.footerText ? [body, { type: "FOOTER", text: d.footerText }] : [body];
}
