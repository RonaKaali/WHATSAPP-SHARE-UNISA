import { z } from "zod";

export type Role = "admin" | "cs";
export const ROLE_LABEL: Record<Role, string> = { admin: "Admin", cs: "Staf CS" };

export type NewUserInput = { name: string; email: string; role: Role; password: string };

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Password minimal ${PASSWORD_MIN} karakter.`)
  .max(PASSWORD_MAX, `Password maksimal ${PASSWORD_MAX} karakter.`)
  .refine((v) => v.trim() === v, "Password tidak boleh diawali atau diakhiri spasi.");

const newUserSchema = z.object({
  name: z.string().trim().min(1, "Isi nama pengguna.").max(120, "Nama terlalu panjang."),
  email: z.string().trim().toLowerCase().pipe(z.email("Email tidak valid.")),
  role: z.enum(["admin", "cs"], { error: "Pilih peran Admin atau Staf CS." }),
  password: z.string({ error: "Isi password." }).pipe(passwordSchema),
});

/** Akun dibuat langsung oleh Admin dengan password awal; tidak ada email undangan. */
export function parseNewUser(raw: Record<string, unknown>): { ok: true; value: NewUserInput } | { ok: false; error: string } {
  const result = newUserSchema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, error: result.error.issues[0]?.message ?? "Data pengguna tidak valid." };
}

export function parsePassword(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const result = z.string({ error: "Isi password." }).pipe(passwordSchema).safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, error: result.error.issues[0]?.message ?? "Password tidak valid." };
}

/** Pesan aturan dari trigger database ditujukan untuk pengguna; error lain disamarkan. */
const RULE_MESSAGES = [
  "Harus ada minimal satu Admin aktif.",
  "Anda tidak bisa mengubah peran atau status akun Anda sendiri.",
];

export function profileUpdateErrorMessage(message: string): string {
  return RULE_MESSAGES.includes(message) ? message : "Perubahan gagal disimpan. Coba lagi.";
}

/** Memetakan kode error Supabase Auth (AuthApiError.code) saat membuat akun ke pesan untuk Admin. */
export function createUserErrorMessage(code: string | undefined): string {
  switch (code) {
    case "email_exists":
    case "user_already_exists":
      return "Email itu sudah terdaftar.";
    case "email_address_invalid":
      return "Email itu ditolak karena tidak valid. Periksa penulisannya.";
    case "weak_password":
      return "Password terlalu lemah. Pakai minimal 8 karakter campuran huruf dan angka.";
    default:
      return "Akun gagal dibuat. Coba lagi.";
  }
}

/** Pesan saat password gagal diubah. */
export function passwordErrorMessage(code: string | undefined): string {
  if (code === "weak_password") return "Password terlalu lemah. Pakai minimal 8 karakter campuran huruf dan angka.";
  if (code === "same_password") return "Password baru sama dengan password lama.";
  return "Password gagal diubah. Coba lagi.";
}

/** Pesan saat akun gagal dihapus; aturan Admin aktif terakhir diteruskan apa adanya. */
export function deleteUserErrorMessage(message: string | undefined): string {
  if (message && /minimal satu Admin aktif/.test(message)) return "Harus ada minimal satu Admin aktif.";
  return "Akun gagal dihapus. Coba lagi.";
}
