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
