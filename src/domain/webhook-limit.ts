/** Batas body webhook. Payload Kirimdev jauh lebih kecil; di atas ini ditolak sebelum tanda tangan diperiksa. */
export const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;

/** Terlalu besar bila header Content-Length (bila ada dan valid) atau panjang body sebenarnya melebihi batas. */
export function isBodyTooLarge(contentLength: string | null, bodyBytes?: number, max = MAX_WEBHOOK_BODY_BYTES): boolean {
  const declared = contentLength === null || contentLength.trim() === "" ? NaN : Number(contentLength);
  if (Number.isFinite(declared) && declared > max) return true;
  return bodyBytes !== undefined && bodyBytes > max;
}
