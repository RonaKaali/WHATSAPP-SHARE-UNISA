/**
 * Normalisasi nomor WhatsApp Kontak ke format E.164 Indonesia (+628…).
 *
 * Nomor seluler Indonesia: "8" diikuti 8–11 digit (9–12 digit setelah kode negara 62),
 * setara 10–13 digit bila ditulis dengan awalan 0.
 */
export type PhoneRejectReason =
  | "kosong"
  | "karakter_tidak_valid"
  | "bukan_nomor_indonesia"
  | "bukan_nomor_seluler"
  | "panjang_tidak_valid";

export type NormalizedPhone = { ok: true; e164: string } | { ok: false; reason: PhoneRejectReason };

const ALLOWED_CHARACTERS = /^[0-9+\-\s().]*$/;
const MIN_NATIONAL_DIGITS = 9;
const MAX_NATIONAL_DIGITS = 12;

export function normalizeIndonesianMobile(input: string): NormalizedPhone {
  const raw = input.trim();
  if (raw === "") return { ok: false, reason: "kosong" };
  if (!ALLOWED_CHARACTERS.test(raw)) return { ok: false, reason: "karakter_tidak_valid" };

  const plusCount = (raw.match(/\+/g) ?? []).length;
  if (plusCount > 1 || (plusCount === 1 && !raw.startsWith("+"))) {
    return { ok: false, reason: "karakter_tidak_valid" };
  }

  const digits = raw.replace(/\D/g, "");
  let national: string;
  if (digits.startsWith("62")) {
    const afterCountryCode = digits.slice(2);
    national = afterCountryCode.startsWith("0") ? afterCountryCode.slice(1) : afterCountryCode;
  } else if (raw.startsWith("+")) {
    return { ok: false, reason: "bukan_nomor_indonesia" };
  } else if (digits.startsWith("0")) {
    national = digits.slice(1);
  } else if (digits.startsWith("8")) {
    national = digits;
  } else {
    return { ok: false, reason: "bukan_nomor_indonesia" };
  }

  if (!national.startsWith("8")) return { ok: false, reason: "bukan_nomor_seluler" };
  if (national.length < MIN_NATIONAL_DIGITS || national.length > MAX_NATIONAL_DIGITS) {
    return { ok: false, reason: "panjang_tidak_valid" };
  }
  return { ok: true, e164: `+62${national}` };
}
