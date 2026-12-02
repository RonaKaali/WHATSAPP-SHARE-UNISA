import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { createUserErrorMessage, deleteUserErrorMessage, parseNewUser, parsePassword, passwordErrorMessage, profileUpdateErrorMessage } from "./users";

describe("validasi akun baru yang dibuat Admin", () => {
  const base = { name: "  Siti Aminah ", email: " Siti@UNISA-Bandung.ac.id ", role: "cs", password: "rahasia123" };
  it("menerima nama, email, peran, dan password yang valid; email dirapikan", () => {
    assert.deepEqual(parseNewUser(base), {
      ok: true,
      value: { name: "Siti Aminah", email: "siti@unisa-bandung.ac.id", role: "cs", password: "rahasia123" },
    });
  });
  it("menolak nama kosong", () => {
    assert.deepEqual(parseNewUser({ ...base, name: "  " }), { ok: false, error: "Isi nama pengguna." });
  });
  it("menolak email yang tidak valid", () => {
    assert.deepEqual(parseNewUser({ ...base, email: "bukan-email" }), { ok: false, error: "Email tidak valid." });
  });
  it("menolak peran di luar Admin dan Staf CS", () => {
    assert.deepEqual(parseNewUser({ ...base, role: "superadmin" }), { ok: false, error: "Pilih peran Admin atau Staf CS." });
  });
  it("menolak password kosong, terlalu pendek, terlalu panjang, atau berspasi di tepi", () => {
    assert.deepEqual(parseNewUser({ ...base, password: null }), { ok: false, error: "Isi password." });
    assert.deepEqual(parseNewUser({ ...base, password: "pendek" }), { ok: false, error: "Password minimal 8 karakter." });
    assert.deepEqual(parseNewUser({ ...base, password: "a".repeat(73) }), { ok: false, error: "Password maksimal 72 karakter." });
    assert.deepEqual(parseNewUser({ ...base, password: " rahasia123" }), { ok: false, error: "Password tidak boleh diawali atau diakhiri spasi." });
  });
  it("password tidak dirapikan diam-diam", () => {
    const r = parseNewUser({ ...base, password: "Ab 12345 x" });
    assert.equal(r.ok && r.value.password, "Ab 12345 x");
  });
});

describe("validasi password baru", () => {
  it("menerima password 8–72 karakter", () => {
    assert.deepEqual(parsePassword("12345678"), { ok: true, value: "12345678" });
  });
  it("menolak password pendek", () => {
    assert.deepEqual(parsePassword("1234567"), { ok: false, error: "Password minimal 8 karakter." });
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

describe("pesan error akun berdasarkan kode error Supabase Auth", () => {
  it("email sudah terdaftar", () => {
    assert.equal(createUserErrorMessage("email_exists"), "Email itu sudah terdaftar.");
    assert.equal(createUserErrorMessage("user_already_exists"), "Email itu sudah terdaftar.");
  });
  it("email ditolak sebagai tidak valid", () => {
    assert.equal(createUserErrorMessage("email_address_invalid"), "Email itu ditolak karena tidak valid. Periksa penulisannya.");
  });
  it("password lemah", () => {
    assert.match(createUserErrorMessage("weak_password"), /terlalu lemah/);
    assert.match(passwordErrorMessage("weak_password"), /terlalu lemah/);
  });
  it("kode lain atau kosong memberi pesan umum", () => {
    assert.equal(createUserErrorMessage(undefined), "Akun gagal dibuat. Coba lagi.");
    assert.equal(passwordErrorMessage("unexpected_failure"), "Password gagal diubah. Coba lagi.");
  });
  it("hapus akun: aturan Admin aktif terakhir diteruskan, error lain disamarkan", () => {
    assert.equal(deleteUserErrorMessage("ERROR: Harus ada minimal satu Admin aktif."), "Harus ada minimal satu Admin aktif.");
    assert.equal(deleteUserErrorMessage("Database error deleting user"), "Akun gagal dihapus. Coba lagi.");
  });
});
