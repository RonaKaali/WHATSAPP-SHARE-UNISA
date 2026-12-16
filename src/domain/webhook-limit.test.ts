import { describe, expect, it } from "vitest";
import { isBodyTooLarge, MAX_WEBHOOK_BODY_BYTES } from "./webhook-limit";

describe("batas ukuran body webhook", () => {
  it("lolos untuk body kecil", () => {
    expect(isBodyTooLarge("500", 500)).toBe(false);
  });
  it("lolos tepat di batas", () => {
    expect(isBodyTooLarge(String(MAX_WEBHOOK_BODY_BYTES), MAX_WEBHOOK_BODY_BYTES)).toBe(false);
  });
  it("ditolak bila Content-Length melebihi batas", () => {
    expect(isBodyTooLarge(String(MAX_WEBHOOK_BODY_BYTES + 1))).toBe(true);
  });
  it("ditolak bila body sebenarnya melebihi batas walau header bohong", () => {
    expect(isBodyTooLarge("10", MAX_WEBHOOK_BODY_BYTES + 1)).toBe(true);
  });
  it("header tidak ada atau tidak valid tidak membuat ditolak sendiri", () => {
    expect(isBodyTooLarge(null, 10)).toBe(false);
    expect(isBodyTooLarge("abc", 10)).toBe(false);
  });
});
