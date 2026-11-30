import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  asConsentStatus,
  asContactType,
  consentFieldsChanged,
  consentRuleError,
  contactSaveError,
  formatPhone,
  parseContactForm,
  parseLabel,
  parseStudyProgram,
  phoneErrorMessage,
  type ContactFormRaw,
} from "./contacts";

const PROGRAM = "7b2c1f3e-8a4d-4f1e-9c2b-1a2b3c4d5e6f";
const LABEL_A = "11111111-2222-4333-8444-555555555555";
const LABEL_B = "66666666-7777-4888-9999-000000000000";
const TODAY = "2026-11-30";

function form(overrides: Partial<ContactFormRaw> = {}): ContactFormRaw {
  return {
    name: "Siti Aminah",
    phone: "0812-3456-7890",
    contactType: "calon_mahasiswa",
    studyProgramId: PROGRAM,
    cohortYear: "2027",
    labelIds: [],
    consentStatus: "unknown",
    consentDate: "",
    consentSource: "",
    ...overrides,
  };
}

function errors(raw: ContactFormRaw) {
  const result = parseContactForm(raw, { today: TODAY });
  assert.equal(result.ok, false, "form seharusnya ditolak");
  return result.ok ? {} : result.errors;
}

describe("form Kontak", () => {
  it("menerima data lengkap dan menormalkan nomor ke E.164", () => {
    assert.deepEqual(parseContactForm(form({ name: "  Siti Aminah  " }), { today: TODAY }), {
      ok: true,
      value: {
        name: "Siti Aminah",
        phoneE164: "+6281234567890",
        contactType: "calon_mahasiswa",
        studyProgramId: PROGRAM,
        cohortYear: 2027,
        labelIds: [],
        consentStatus: "unknown",
        consentAt: null,
        consentSource: null,
      },
    });
  });

  it("nama, Program Studi, dan Angkatan boleh kosong", () => {
    const result = parseContactForm(form({ name: "", studyProgramId: "", cohortYear: "", contactType: "unknown" }), { today: TODAY });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.value.name, "");
      assert.equal(result.value.studyProgramId, null);
      assert.equal(result.value.cohortYear, null);
    }
  });

  it("menolak nomor yang bukan seluler Indonesia dengan pesan yang jelas", () => {
    assert.equal(errors(form({ phone: "" })).phone, "Isi nomor WhatsApp.");
    assert.equal(errors(form({ phone: "022-1234567" })).phone, "Nomor itu bukan nomor seluler. Nomor WhatsApp Indonesia diawali 08 atau +628.");
    assert.equal(errors(form({ phone: "+1 415 555 0100" })).phone, "Hanya nomor Indonesia (+62) yang bisa dipakai.");
  });

  it("menolak jenis Kontak di luar daftar", () => {
    assert.equal(errors(form({ contactType: "dosen" })).contactType, "Pilih jenis Kontak.");
  });

  it("Angkatan harus tahun 4 digit antara 2000 dan dua tahun ke depan", () => {
    const message = "Angkatan harus tahun 4 digit antara 2000 dan 2028.";
    assert.equal(errors(form({ cohortYear: "27" })).cohortYear, message);
    assert.equal(errors(form({ cohortYear: "1999" })).cohortYear, message);
    assert.equal(errors(form({ cohortYear: "2029" })).cohortYear, message);
    assert.equal(errors(form({ cohortYear: "2026.5" })).cohortYear, message);
    assert.equal(parseContactForm(form({ cohortYear: " 2028 " }), { today: TODAY }).ok, true);
  });

  it("menolak nama yang terlalu panjang", () => {
    assert.equal(errors(form({ name: "a".repeat(121) })).name, "Nama maksimal 120 karakter.");
  });

  it("menolak Program Studi dan label yang bukan ID valid; label kembar dihapus", () => {
    assert.equal(errors(form({ studyProgramId: "abc" })).studyProgramId, "Pilih Program Studi dari daftar.");
    assert.equal(errors(form({ labelIds: ["xyz"] })).labelIds, "Label tidak valid. Muat ulang halaman.");
    const result = parseContactForm(form({ labelIds: [LABEL_A, LABEL_B, LABEL_A] }), { today: TODAY });
    assert.ok(result.ok);
    if (result.ok) assert.deepEqual(result.value.labelIds, [LABEL_A, LABEL_B]);
  });

  it("Setuju wajib punya tanggal dan sumber; tanggal disimpan sebagai awal hari WIB", () => {
    const missing = errors(form({ consentStatus: "opted_in" }));
    assert.equal(missing.consentDate, "Isi tanggal Persetujuan.");
    assert.equal(missing.consentSource, "Isi dari mana Persetujuan diperoleh.");
    const result = parseContactForm(form({ consentStatus: "opted_in", consentDate: "2026-11-01", consentSource: " Formulir PMB " }), { today: TODAY });
    assert.ok(result.ok);
    if (result.ok) {
      assert.equal(result.value.consentAt, "2026-11-01T00:00:00+07:00");
      assert.equal(result.value.consentSource, "Formulir PMB");
    }
  });

  it("tanggal Persetujuan tidak boleh setelah hari ini atau berformat salah", () => {
    assert.equal(errors(form({ consentStatus: "opted_in", consentDate: "2026-12-01", consentSource: "Formulir PMB" })).consentDate, "Tanggal Persetujuan tidak boleh setelah hari ini.");
    assert.equal(errors(form({ consentStatus: "opted_in", consentDate: "30/11/2026", consentSource: "Formulir PMB" })).consentDate, "Tanggal tidak valid.");
    assert.equal(errors(form({ consentStatus: "opted_in", consentDate: "2026-02-30", consentSource: "Formulir PMB" })).consentDate, "Tanggal tidak valid.");
    assert.equal(parseContactForm(form({ consentStatus: "opted_in", consentDate: TODAY, consentSource: "Formulir PMB" }), { today: TODAY }).ok, true);
  });

  it("Berhenti Berlangganan boleh tanpa tanggal dan sumber (tanggal diisi sistem)", () => {
    const result = parseContactForm(form({ consentStatus: "opted_out" }), { today: TODAY });
    assert.ok(result.ok);
    if (result.ok) {
      assert.equal(result.value.consentAt, null);
      assert.equal(result.value.consentSource, null);
    }
  });

  it("Belum ada data mengabaikan tanggal dan sumber yang terisi", () => {
    const result = parseContactForm(form({ consentStatus: "unknown", consentDate: "2026-11-01", consentSource: "Formulir PMB" }), { today: TODAY });
    assert.ok(result.ok);
    if (result.ok) {
      assert.equal(result.value.consentAt, null);
      assert.equal(result.value.consentSource, null);
    }
  });

  it("sumber Persetujuan maksimal 200 karakter", () => {
    assert.equal(errors(form({ consentStatus: "opted_in", consentDate: TODAY, consentSource: "x".repeat(201) })).consentSource, "Sumber maksimal 200 karakter.");
  });

  it("status Persetujuan di luar daftar ditolak", () => {
    assert.equal(errors(form({ consentStatus: "maybe" })).consentStatus, "Pilih status Persetujuan.");
  });
});

describe("aturan perubahan Persetujuan (dicek ulang oleh database)", () => {
  it("Staf CS tidak bisa mencatat Setuju", () => {
    assert.equal(consentRuleError({ role: "cs", previous: null, next: "opted_in" }), "Hanya Admin yang bisa mencatat Persetujuan Setuju.");
    assert.equal(consentRuleError({ role: "cs", previous: "unknown", next: "opted_in" }), "Hanya Admin yang bisa mencatat Persetujuan Setuju.");
  });

  it("Staf CS boleh mencatat Berhenti Berlangganan dan mempertahankan Setuju yang sudah ada", () => {
    assert.equal(consentRuleError({ role: "cs", previous: "opted_in", next: "opted_out" }), null);
    assert.equal(consentRuleError({ role: "cs", previous: "opted_in", next: "opted_in" }), null);
    assert.equal(consentRuleError({ role: "cs", previous: null, next: "unknown" }), null);
  });

  it("dari Berhenti Berlangganan: Staf CS tidak bisa mengubah; Admin hanya ke Setuju", () => {
    assert.equal(consentRuleError({ role: "cs", previous: "opted_out", next: "unknown" }), "Hanya Admin yang bisa mengubah status Berhenti Berlangganan.");
    assert.equal(consentRuleError({ role: "admin", previous: "opted_out", next: "unknown" }), "Berhenti Berlangganan hanya bisa diubah menjadi Setuju, dengan tanggal dan sumber izin.");
    assert.equal(consentRuleError({ role: "admin", previous: "opted_out", next: "opted_in" }), null);
    assert.equal(consentRuleError({ role: "cs", previous: "opted_out", next: "opted_out" }), null);
  });
});

describe("deteksi perubahan Persetujuan saat mengedit", () => {
  const stored = { consentStatus: "opted_out" as const, consentAt: "2026-11-20T03:15:42.123+00:00", consentSource: "Diminta lewat telepon" };

  it("form yang hanya menampilkan ulang tanggal yang sama tidak dianggap perubahan", () => {
    assert.equal(consentFieldsChanged(stored, { consentStatus: "opted_out", consentAt: "2026-11-20T00:00:00+07:00", consentSource: "Diminta lewat telepon" }), false);
  });

  it("status, tanggal, atau sumber yang berbeda dianggap perubahan", () => {
    assert.equal(consentFieldsChanged(stored, { consentStatus: "opted_in", consentAt: "2026-11-20T00:00:00+07:00", consentSource: "Diminta lewat telepon" }), true);
    assert.equal(consentFieldsChanged(stored, { consentStatus: "opted_out", consentAt: "2026-11-19T00:00:00+07:00", consentSource: "Diminta lewat telepon" }), true);
    assert.equal(consentFieldsChanged(stored, { consentStatus: "opted_out", consentAt: "2026-11-20T00:00:00+07:00", consentSource: "Formulir" }), true);
  });

  it("Berhenti Berlangganan tanpa tanggal di form tidak mengubah tanggal yang tersimpan", () => {
    assert.equal(consentFieldsChanged(stored, { consentStatus: "opted_out", consentAt: null, consentSource: "Diminta lewat telepon" }), false);
  });
});

describe("error saat menyimpan Kontak", () => {
  it("meneruskan pesan aturan Persetujuan dari database ke kolom Persetujuan", () => {
    for (const message of [
      "Hanya Admin yang bisa mencatat Persetujuan Setuju.",
      "Hanya Admin yang bisa mengubah status Berhenti Berlangganan.",
      "Berhenti Berlangganan hanya bisa diubah menjadi Setuju, dengan tanggal dan sumber izin.",
      "Tanggal Persetujuan tidak boleh di masa depan.",
    ]) {
      assert.deepEqual(contactSaveError({ code: "P0001", message }), { field: "consentStatus", message });
    }
  });

  it("Program Studi nonaktif ditampilkan di kolom Program Studi", () => {
    const message = "Program Studi itu sudah nonaktif atau tidak ada. Pilih Program Studi lain.";
    assert.deepEqual(contactSaveError({ code: "P0001", message }), { field: "studyProgramId", message });
  });

  it("menerjemahkan pelanggaran aturan tabel", () => {
    assert.deepEqual(contactSaveError({ code: "23505", message: 'duplicate key value violates unique constraint "contacts_phone_e164_key"' }), {
      field: "phone",
      message: "Nomor itu sudah dipakai Kontak lain.",
    });
    assert.deepEqual(contactSaveError({ code: "23514", message: 'new row for relation "contacts" violates check constraint "contacts_consent_complete"' }), {
      field: "consentStatus",
      message: "Persetujuan Setuju wajib punya tanggal dan sumber.",
    });
  });

  it("menyamarkan error lain dan menampilkannya di atas form", () => {
    assert.deepEqual(contactSaveError({ code: "42501", message: "permission denied for table contacts" }), { field: null, message: "Kontak gagal disimpan. Coba lagi." });
    assert.deepEqual(contactSaveError({ code: "P0001", message: "pesan internal lain" }), { field: null, message: "Kontak gagal disimpan. Coba lagi." });
  });
});

describe("nilai dari database", () => {
  it("nilai tak dikenal dianggap paling aman", () => {
    assert.equal(asConsentStatus("opted_in"), "opted_in");
    assert.equal(asConsentStatus("aneh"), "unknown");
    assert.equal(asContactType("mahasiswa_baru"), "mahasiswa_baru");
    assert.equal(asContactType("aneh"), "unknown");
  });
});

describe("pesan nomor ditolak", () => {
  it("setiap alasan punya pesan", () => {
    assert.equal(phoneErrorMessage("karakter_tidak_valid"), "Nomor hanya boleh berisi angka, spasi, tanda +, -, titik, atau kurung.");
    assert.equal(phoneErrorMessage("panjang_tidak_valid"), "Panjang nomor tidak sesuai nomor seluler Indonesia (10–13 digit dengan awalan 0).");
  });
});

describe("tampilan nomor", () => {
  it("menampilkan nomor E.164 dalam kelompok yang mudah dibaca", () => {
    assert.equal(formatPhone("+6281234567890"), "+62 812-3456-7890");
    assert.equal(formatPhone("+62812345678"), "+62 812-3456-78");
  });
});

describe("form Program Studi", () => {
  it("menerima nama, jenjang, dan fakultas", () => {
    assert.deepEqual(parseStudyProgram({ name: " Keperawatan ", level: "S1", faculty: " Fakultas Ilmu Kesehatan " }), {
      ok: true,
      value: { name: "Keperawatan", level: "S1", faculty: "Fakultas Ilmu Kesehatan" },
    });
  });
  it("menolak nama kosong dan jenjang di luar daftar", () => {
    assert.deepEqual(parseStudyProgram({ name: " ", level: "S1", faculty: "" }), { ok: false, error: "Isi nama Program Studi." });
    assert.deepEqual(parseStudyProgram({ name: "Keperawatan", level: "SMA", faculty: "" }), { ok: false, error: "Pilih jenjang." });
  });
});

describe("form label", () => {
  it("merapikan nama dan membatasi panjang", () => {
    assert.deepEqual(parseLabel({ name: "  Pameran 2026 " }), { ok: true, value: { name: "Pameran 2026" } });
    assert.deepEqual(parseLabel({ name: "" }), { ok: false, error: "Isi nama label." });
    assert.deepEqual(parseLabel({ name: "x".repeat(41) }), { ok: false, error: "Nama label maksimal 40 karakter." });
  });
});
