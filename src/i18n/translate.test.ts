import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { EN } from "./en";
import { parseLocale, translate } from "./translate";

describe("terjemahan antarmuka", () => {
  it("bahasa Indonesia mengembalikan teks sumber, isian diisi, akhiran konteks dibuang", () => {
    assert.equal(translate("id", "Simpan"), "Simpan");
    assert.equal(translate("id", "{n} Kontak tersimpan.", { n: 5 }), "5 Kontak tersimpan.");
    assert.equal(translate("id", "Kampanye|pengirim"), "Kampanye");
  });

  it("bahasa Inggris memakai kamus dan mengisi isian", () => {
    assert.equal(translate("en", "Simpan"), "Save");
    assert.equal(translate("en", "{n} Kontak tersimpan.", { n: 5 }), "5 Contacts saved.");
    assert.equal(translate("en", "Kampanye|pengirim"), "Campaign");
    assert.equal(translate("en", "Kampanye"), "Campaigns");
  });

  it("bentuk tunggal dipakai bila {n} bernilai 1", () => {
    assert.equal(translate("en", "{n} Kontak tersimpan.", { n: 1 }), "1 Contact saved.");
    assert.equal(translate("en", "{n} Kontak tersimpan.", { n: "1.250" }), "1.250 Contacts saved.");
    assert.equal(translate("id", "{n} Kontak tersimpan.", { n: 1 }), "1 Kontak tersimpan.");
  });

  it("konteks yang tidak ada di kamus jatuh ke kata dasarnya", () => {
    assert.equal(translate("en", "Umum|kategori"), "General");
    assert.equal(translate("en", "Biaya|kategori"), "Fees");
  });

  it("pesan server yang sudah berisi angka diterjemahkan lewat pola, isinya ikut diterjemahkan bila ada di kamus", () => {
    assert.equal(translate("en", "Pengiriman dimulai ke 120 penerima."), "Sending started to 120 recipients.");
    assert.equal(translate("en", "Hanya Admin yang bisa mengimpor Kontak. Tidak ada Kontak yang tersimpan."), "Only Admins can import Contacts. No Contacts were saved.");
  });

  it("teks yang tidak ada di kamus tampil apa adanya", () => {
    assert.equal(translate("en", "Fakultas Ilmu Kesehatan"), "Fakultas Ilmu Kesehatan");
  });

  it("bahasa selain en dianggap Indonesia", () => {
    assert.equal(parseLocale("en"), "en");
    assert.equal(parseLocale("fr"), "id");
    assert.equal(parseLocale(undefined), "id");
  });

  it("setiap teks t(\"…\") di kode punya terjemahan, dengan isian yang sama", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && !name.includes(".test.")) files.push(path);
      }
    };
    walk(join(process.cwd(), "src"));
    const missing: string[] = [];
    const wrongVars: string[] = [];
    const vars = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(",");
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      for (const m of src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) {
        const key = JSON.parse(`"${m[1]}"`) as string;
        const base = key.replace(/\|[a-z]+$/, "");
        const en = EN[key] ?? EN[base];
        if (en === undefined) missing.push(`${file}: ${key}`);
        else if (vars(en) !== vars(key)) wrongVars.push(`${file}: ${key}`);
      }
    }
    assert.deepEqual(missing, []);
    assert.deepEqual(wrongVars, []);
  });
});
