import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { formatJakartaDate, jakartaDate, startOfJakartaDay } from "./jakarta-date";

describe("tanggal di zona waktu WIB", () => {
  it("mengambil tanggal WIB dari waktu UTC, termasuk yang sudah lewat tengah malam WIB", () => {
    assert.equal(jakartaDate(new Date("2026-11-30T16:59:59Z")), "2026-11-30");
    assert.equal(jakartaDate(new Date("2026-11-30T17:00:00Z")), "2026-12-01");
    assert.equal(jakartaDate("2026-11-01T00:00:00+07:00"), "2026-11-01");
  });

  it("mengubah tanggal menjadi awal hari WIB", () => {
    assert.equal(startOfJakartaDay("2026-11-01"), "2026-11-01T00:00:00+07:00");
  });

  it("menampilkan tanggal dalam bahasa Indonesia", () => {
    assert.equal(formatJakartaDate("2026-11-01T00:00:00+07:00"), "1 November 2026");
  });
});
