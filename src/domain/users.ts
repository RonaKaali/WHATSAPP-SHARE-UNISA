import { z } from "zod";

export type Role = "admin" | "cs";
export const ROLE_LABEL: Record<Role, string> = { admin: "Admin", cs: "Staf CS" };

export type InviteInput = { name: string; email: string; role: Role };

const inviteSchema = z.object({
  name: z.string().trim().min(1, "Isi nama pengguna.").max(120, "Nama terlalu panjang."),
  email: z.string().trim().toLowerCase().pipe(z.email("Email tidak valid.")),
  role: z.enum(["admin", "cs"], { error: "Pilih peran Admin atau Staf CS." }),
});

export function parseInvite(raw: Record<string, unknown>): { ok: true; value: InviteInput } | { ok: false; error: string } {
  const result = inviteSchema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, error: result.error.issues[0]?.message ?? "Data undangan tidak valid." };
}

/** Pesan aturan dari trigger database ditujukan untuk pengguna; error lain disamarkan. */
const RULE_MESSAGES = [
  "Harus ada minimal satu Admin aktif.",
  "Anda tidak bisa mengubah peran atau status akun Anda sendiri.",
];

export function profileUpdateErrorMessage(message: string): string {
  return RULE_MESSAGES.includes(message) ? message : "Perubahan gagal disimpan. Coba lagi.";
}

const SMTP_PROBLEM = "Email undangan gagal dikirim: pengirim email (SMTP) Supabase belum diatur, atau batas kirim email tercapai.";

/** Memetakan kode error Supabase Auth (AuthApiError.code) ke pesan untuk Admin. */
export function inviteErrorMessage(code: string | undefined): string {
  switch (code) {
    case "email_exists":
    case "user_already_exists":
      return "Email itu sudah terdaftar.";
    case "email_address_invalid":
      return "Email itu ditolak karena tidak valid. Periksa penulisannya.";
    case "email_address_not_authorized":
    case "over_email_send_rate_limit":
      return SMTP_PROBLEM;
    default:
      return "Undangan gagal dibuat. Coba lagi.";
  }
}
