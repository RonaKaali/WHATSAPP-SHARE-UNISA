import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifikasi header `X-Kirim-Signature: t=<detik Unix>,v1=<hex>[,v1=<hex>...]` dari Kirimdev.
 * String yang ditandatangani: `"{t}.{raw_body}"`, HMAC-SHA256, hex. Lolos bila salah satu
 * `v1` cocok dengan salah satu secret aktif (mendukung rotasi secret).
 */
export type VerifyKirimSignatureInput = {
  rawBody: string;
  header: string | null | undefined;
  secrets: readonly string[];
  nowSeconds: number;
  toleranceSeconds?: number;
};

const DEFAULT_TOLERANCE_SECONDS = 300;
const SHA256_HEX = /^[0-9a-f]{64}$/i;

export function verifyKirimSignature(input: VerifyKirimSignatureInput): boolean {
  const { rawBody, header, secrets, nowSeconds } = input;
  const tolerance = input.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (!header || secrets.length === 0) return false;

  let timestamp: number | null = null;
  const signatures: Buffer[] = [];
  for (const part of header.split(",")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === "t") {
      timestamp = /^\d+$/.test(value) ? Number(value) : null;
    } else if (key === "v1" && SHA256_HEX.test(value)) {
      signatures.push(Buffer.from(value, "hex"));
    }
  }

  if (timestamp === null || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > tolerance) return false;

  const signedPayload = `${timestamp}.${rawBody}`;
  return secrets.some((secret) => {
    const expected = createHmac("sha256", secret).update(signedPayload).digest();
    return signatures.some((received) => received.length === expected.length && timingSafeEqual(received, expected));
  });
}
