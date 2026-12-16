import { describe, expect, it } from "vitest";
import { runnerState } from "./health";

const now = new Date("2026-12-11T10:00:00Z");

describe("status job runner untuk health check", () => {
  it("never bila belum ada heartbeat", () => {
    expect(runnerState(null, now)).toBe("never");
  });
  it("ok bila heartbeat terakhir 1 menit lalu", () => {
    expect(runnerState("2026-12-11T09:59:00Z", now)).toBe("ok");
  });
  it("ok tepat di batas 2 menit", () => {
    expect(runnerState("2026-12-11T09:58:00Z", now)).toBe("ok");
  });
  it("stale bila lebih dari 2 menit", () => {
    expect(runnerState("2026-12-11T09:57:59Z", now)).toBe("stale");
  });
});
