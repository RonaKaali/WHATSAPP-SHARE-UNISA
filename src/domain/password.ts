const MIN_LENGTH = 8;

/** Mengembalikan pesan kesalahan untuk pengguna, atau null bila password baru valid. */
export function validateNewPassword(password: string, confirmation: string): string | null {
  if (password.trim() === "") return "Password tidak boleh hanya berisi spasi.";
  if (password.length < MIN_LENGTH) return `Password minimal ${MIN_LENGTH} karakter.`;
  if (password !== confirmation) return "Ulangan password tidak sama.";
  return null;
}
