import { EN } from "./en";

/** Bahasa antarmuka. Teks sumber ditulis dalam bahasa Indonesia; kamus `EN` memetakannya ke bahasa Inggris. */
export type Locale = "id" | "en";
export const LOCALES: Locale[] = ["id", "en"];
export const LOCALE_COOKIE = "unisa-bahasa";
export type Vars = Record<string, string | number>;
export type TFunction = (text: string, vars?: Vars) => string;

export function parseLocale(value: string | undefined | null): Locale {
  return value === "en" ? "en" : "id";
}

/** Tag BCP-47 untuk format angka dan tanggal. */
export function intlLocale(locale: Locale): string {
  return locale === "en" ? "en-GB" : "id-ID";
}

const PLACEHOLDER = /\{(\w+)\}/g;

/** Nilai kamus "tunggal||jamak" memilih bentuk tunggal bila isian {n} bernilai 1. */
function pluralize(value: string, vars?: Vars): string {
  if (!value.includes("||")) return value;
  const [one = value, many = value] = value.split("||");
  return vars && String(vars.n) === "1" ? one : many;
}

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(PLACEHOLDER, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const exact = new Map<string, string>(Object.entries(EN));

/**
 * Entri berpola ("{n} Kontak tersimpan.") juga dicocokkan ke teks yang sudah jadi, mis. pesan galat dari
 * server yang sudah berisi angka. Isi yang tertangkap ikut diterjemahkan bila ada di kamus.
 */
const patterns = Object.entries(EN)
  .filter(([key]) => /\{\w+\}/.test(key))
  // Pola paling spesifik (teks tetap terpanjang) dicoba lebih dulu.
  .sort(([a], [b]) => b.replace(PLACEHOLDER, "").length - a.replace(PLACEHOLDER, "").length)
  .map(([key, value]) => {
    const names: string[] = [];
    const source = escapeRegExp(key).replace(/\\\{(\w+)\\\}/g, (_m, name: string) => {
      names.push(name);
      return "([\\s\\S]+?)";
    });
    return { re: new RegExp(`^${source}$`), names, value };
  });

/** Akhiran konteks ("Kampanye|pengirim") membedakan kata yang sama dengan terjemahan berbeda; tidak pernah ditampilkan. */
const CONTEXT = /\|[a-z]+$/;

export function translate(locale: Locale, text: string, vars?: Vars): string {
  if (!text) return text;
  const base = CONTEXT.test(text) ? text.replace(CONTEXT, "") : text;
  if (locale === "id") return interpolate(base, vars);
  const hit = exact.get(text) ?? exact.get(base);
  if (hit !== undefined) return interpolate(pluralize(hit, vars), vars);
  if (!vars) {
    for (const p of patterns) {
      const m = p.re.exec(base);
      if (!m) continue;
      const captured: Vars = {};
      p.names.forEach((name, i) => {
        const v = m[i + 1] ?? "";
        captured[name] = exact.get(v) ?? v;
      });
      return interpolate(pluralize(p.value, captured), captured);
    }
  }
  return interpolate(base, vars);
}

export function makeT(locale: Locale): TFunction {
  return (text, vars) => translate(locale, text, vars);
}
