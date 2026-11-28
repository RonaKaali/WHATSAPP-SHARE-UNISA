import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { requiresSession, isApiRoute } from "./route-access";

describe("route yang wajib login", () => {
  it("halaman login, reset password, dan alur konfirmasi email terbuka tanpa sesi", () => {
    for (const path of ["/login", "/reset-password", "/auth/confirm", "/auth/confirm?token_hash=x"]) {
      assert.equal(requiresSession(path), false, path);
    }
  });

  it("halaman aplikasi wajib sesi", () => {
    for (const path of ["/", "/dashboard", "/inbox", "/inbox/abc", "/contacts", "/admin/users", "/update-password"]) {
      assert.equal(requiresSession(path), true, path);
    }
  });

  it("tidak tertipu awalan yang mirip (/login-palsu, /authx)", () => {
    for (const path of ["/login-palsu", "/loginx", "/authx", "/reset-password-lain"]) {
      assert.equal(requiresSession(path), true, path);
    }
  });

  it("route API memeriksa otorisasinya sendiri (webhook pakai tanda tangan, runner pakai secret)", () => {
    for (const path of ["/api/webhooks/kirimdev", "/api/jobs/run", "/api/health"]) {
      assert.equal(isApiRoute(path), true, path);
      assert.equal(requiresSession(path), false, path);
    }
    assert.equal(isApiRoute("/apix"), false);
  });
});
