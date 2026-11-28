import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { inviteErrorMessage, parseInvite, profileUpdateErrorMessage } from "./users";

describe("validasi undangan pengguna", () => {
  it("menerima nama, email, dan peran yang valid; email dirapikan", () => {
    assert.deepEqual(parseInvite({ name: "  Siti Aminah ", email: " Siti@UNISA-Bandung.ac.id ", role: "cs" }), {
      ok: true,
      value: { name: "Siti Aminah", email: "siti@unisa-bandung.ac.id", role: "cs" },
    });
  });
  it("menolak nama kosong", () => {
    assert.deepEqual(parseInvite({ name: "  ", email: "a@b.id", role: "cs" }), { ok: false, error: "Isi nama pengguna." });
  });
  it("menolak email yang tidak valid", () => {
    assert.deepEqual(parseInvite({ name: "Siti", email: "bukan-email", role: "cs" }), { ok: false, error: "Email tidak valid." });
  });
  it("menolak peran di luar Admin dan Staf CS", () => {
    assert.deepEqual(parseInvite({ name: "Siti", email: "a@b.id", role: "superadmin" }), { ok: false, error: "Pilih peran Admin atau Staf CS." });
  });
});

describe("pesan error perubahan profil untuk pengguna", () => {
  it("meneruskan pesan aturan dari database apa adanya", () => {
    assert.equal(profileUpdateErrorMessage("Harus ada minimal satu Admin aktif."), "Harus ada minimal satu Admin aktif.");
    assert.equal(
      profileUpdateErrorMessage("Anda tidak bisa mengubah peran atau status akun Anda sendiri."),
      "Anda tidak bisa mengubah peran atau status akun Anda sendiri.",
    );
  });
  it("menyamarkan error teknis lain", () => {
    assert.equal(profileUpdateErrorMessage("connection reset by peer"), "Perubahan gagal disimpan. Coba lagi.");
  });
});

describe("pesan error undangan berdasarkan kode error Supabase Auth", () => {
  it("email sudah terdaftar", () => {
    assert.equal(inviteErrorMessage("email_exists"), "Email itu sudah terdaftar.");
    assert.equal(inviteErrorMessage("user_already_exists"), "Email itu sudah terdaftar.");
  });
  it("email ditolak sebagai tidak valid", () => {
    assert.equal(inviteErrorMessage("email_address_invalid"), "Email itu ditolak karena tidak valid. Periksa penulisannya.");
  });
  it("pengirim email belum diatur atau batas kirim tercapai", () => {
    const smtp = "Email undangan gagal dikirim: pengirim email (SMTP) Supabase belum diatur, atau batas kirim email tercapai.";
    assert.equal(inviteErrorMessage("email_address_not_authorized"), smtp);
    assert.equal(inviteErrorMessage("over_email_send_rate_limit"), smtp);
  });
  it("kode lain atau kosong memberi pesan umum", () => {
    assert.equal(inviteErrorMessage(undefined), "Undangan gagal dibuat. Coba lagi.");
    assert.equal(inviteErrorMessage("unexpected_failure"), "Undangan gagal dibuat. Coba lagi.");
  });
});
