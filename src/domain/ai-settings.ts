import { z } from "zod";

/** Isian halaman Pengaturan AI → baris `sistem.ai_settings`. Batas sama dengan constraint database. */
const intIn = (label: string, min: number, max: number) =>
  z.coerce.number({ message: `${label} harus angka.` }).int(`${label} harus bilangan bulat.`).min(min, `${label} paling kecil ${min}.`).max(max, `${label} paling besar ${max.toLocaleString("id-ID")}.`);

const schema = z.object({
  auto_reply_enabled: z.boolean(),
  model: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === "" || /^[A-Za-z0-9._:/-]{3,120}$/.test(v), "ID model tidak valid. Salin dari openrouter.ai/models, mis. openai/gpt-4o-mini."),
  confidence_threshold: z.coerce.number({ message: "Ambang keyakinan harus angka." }).min(0, "Ambang keyakinan antara 0 dan 1.").max(1, "Ambang keyakinan antara 0 dan 1."),
  style_instructions: z.string().trim().max(4000, "Gaya Bahasa AI paling panjang 4.000 karakter."),
  registration_url: z
    .string()
    .trim()
    .max(500, "Link Pendaftaran terlalu panjang.")
    .refine((v) => {
      if (v === "") return true;
      try {
        const u = new URL(v);
        return u.protocol === "https:" && u.hostname.includes(".");
      } catch {
        return false;
      }
    }, "Link Pendaftaran harus alamat lengkap yang diawali https://, mis. https://pmb.unisa-bandung.ac.id")
    .transform((v) => (v === "" ? null : v)),
  stop_keywords: z
    .string()
    .transform((v) => [...new Set(v.split(/[,\n]/).map((k) => k.trim().toUpperCase()).filter(Boolean))])
    .refine((v) => v.length >= 1, "Isi minimal satu Kata Kunci Berhenti.")
    .refine((v) => v.length <= 10, "Paling banyak 10 Kata Kunci Berhenti.")
    .refine((v) => v.every((k) => k.length <= 30), "Setiap Kata Kunci Berhenti paling panjang 30 karakter."),
  stop_confirmation_text: z.string().trim().min(1, "Isi pesan konfirmasi Berhenti Berlangganan.").max(1000, "Pesan konfirmasi paling panjang 1.000 karakter."),
  debounce_seconds: intIn("Jeda gabung pesan", 0, 120),
  attribution_days: intIn("Masa Atribusi Kampanye", 1, 90),
  send_rate_per_minute: intIn("Laju kirim", 1, 1000),
  daily_recipient_warning: intIn("Batas harian penerima", 1, 1_000_000),
});

export type AiSettingsUpdate = z.output<typeof schema>;

export function parseAiSettingsForm(form: Record<string, string | boolean>): { ok: true; value: AiSettingsUpdate } | { ok: false; error: string; field: string } {
  const parsed = schema.safeParse(form);
  if (parsed.success) return { ok: true, value: parsed.data };
  const issue = parsed.error.issues[0];
  return { ok: false, error: issue?.message ?? "Isian tidak valid.", field: String(issue?.path[0] ?? "") };
}
