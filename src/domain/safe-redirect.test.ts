import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { safeRedirectPath } from "./safe-redirect";

describe("tujuan redirect setelah tautan email", () => {
  it("menerima path internal", () => {
    assert.equal(safeRedirectPath("/update-password", "/dashboard"), "/update-password");
    assert.equal(safeRedirectPath("/inbox?tab=saya", "/dashboard"), "/inbox?tab=saya");
  });
  it("memakai fallback bila kosong", () => {
    assert.equal(safeRedirectPath(null, "/dashboard"), "/dashboard");
    assert.equal(safeRedirectPath("", "/dashboard"), "/dashboard");
  });
  it("menolak URL luar dan trik open redirect", () => {
    for (const bad of ["https://jahat.example", "//jahat.example", "/\\jahat.example", "javascript:alert(1)", "dashboard", "/%2F%2Fjahat.example"]) {
      assert.equal(safeRedirectPath(bad, "/dashboard"), "/dashboard", bad);
    }
  });
});
