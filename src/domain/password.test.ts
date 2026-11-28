import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { validateNewPassword } from "./password";

describe("validasi password baru", () => {
  it("menerima password minimal 8 karakter yang diulang sama", () => {
    assert.equal(validateNewPassword("rahasia123", "rahasia123"), null);
  });
  it("menolak password kurang dari 8 karakter", () => {
    assert.equal(validateNewPassword("pendek1", "pendek1"), "Password minimal 8 karakter.");
  });
  it("menolak bila ulangan password berbeda", () => {
    assert.equal(validateNewPassword("rahasia123", "rahasia124"), "Ulangan password tidak sama.");
  });
  it("menolak password yang hanya berisi spasi", () => {
    assert.equal(validateNewPassword("          ", "          "), "Password tidak boleh hanya berisi spasi.");
  });
});
