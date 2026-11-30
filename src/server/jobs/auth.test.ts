import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { isAuthorizedRunner } from "./auth";

const SECRET = "s".repeat(40);

describe("isAuthorizedRunner (/api/jobs/run)", () => {
  it("menerima secret yang benar", () => {
    assert.equal(isAuthorizedRunner(`Bearer ${SECRET}`, SECRET), true);
  });
  it("menolak secret salah, header hilang, atau format lain", () => {
    assert.equal(isAuthorizedRunner(`Bearer ${"x".repeat(40)}`, SECRET), false);
    assert.equal(isAuthorizedRunner(null, SECRET), false);
    assert.equal(isAuthorizedRunner(SECRET, SECRET), false);
  });
  it("menolak semua permintaan bila secret belum diatur atau terlalu pendek", () => {
    assert.equal(isAuthorizedRunner("Bearer ", undefined), false);
    assert.equal(isAuthorizedRunner("Bearer pendek", "pendek"), false);
  });
});
