import { describe, expect, it } from "vitest";
import { readTextLimited } from "./read-body-limited";

const post = (body: BodyInit | null) => new Request("http://x.test", { method: "POST", body });

describe("readTextLimited", () => {
  it("membaca body kecil utuh", async () => {
    expect(await readTextLimited(post('{"a":1}'), 100)).toBe('{"a":1}');
  });
  it("body kosong menghasilkan string kosong", async () => {
    expect(await readTextLimited(post(null), 100)).toBe("");
  });
  it("tepat di batas lolos", async () => {
    expect(await readTextLimited(post("a".repeat(100)), 100)).toBe("a".repeat(100));
  });
  it("melebihi batas menghasilkan null", async () => {
    expect(await readTextLimited(post("a".repeat(101)), 100)).toBeNull();
  });
  it("body stream tanpa Content-Length yang melebihi batas ditolak", async () => {
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode("a".repeat(60)));
        c.enqueue(new TextEncoder().encode("a".repeat(60)));
        c.close();
      },
    });
    const req = new Request("http://x.test", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    expect(await readTextLimited(req, 100)).toBeNull();
  });
});
