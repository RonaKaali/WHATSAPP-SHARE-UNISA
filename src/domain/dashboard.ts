/**
 * Persentase bulat yang jumlahnya tepat 100 (metode sisa terbesar).
 * Bagian yang berisi tidak ditampilkan 0% selama masih bisa diambil dari bagian terbesar.
 */
export function percentShares(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => 0);
  const exact = counts.map((c) => (c / total) * 100);
  const shares = exact.map(Math.floor);
  let missing = 100 - shares.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of byRemainder) {
    if (missing <= 0) break;
    shares[i]! += 1;
    missing -= 1;
  }
  for (let i = 0; i < counts.length; i++) {
    if (counts[i]! > 0 && shares[i] === 0) {
      const largest = shares.indexOf(Math.max(...shares));
      if (shares[largest]! > 1) {
        shares[largest]! -= 1;
        shares[i] = 1;
      }
    }
  }
  return shares;
}

export type RankedItem<T> = T & { width: number };

/** Terbanyak dulu (seri menurut label); `width` = persen panjang batang relatif terhadap yang terbanyak. */
export function rankByCount<T extends { label: string; count: number }>(items: T[]): RankedItem<T>[] {
  const max = Math.max(0, ...items.map((i) => i.count));
  return [...items]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "id"))
    .map((item) => ({ ...item, width: max === 0 ? 0 : Math.round((item.count / max) * 100) }));
}

const jakartaHour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hourCycle: "h23" });

/** Sapaan menurut jam WIB: pagi 04–10, siang 11–14, sore 15–17, malam selebihnya. */
export function greeting(now: Date): string {
  const hour = Number(jakartaHour.format(now));
  if (hour >= 4 && hour <= 10) return "Selamat pagi";
  if (hour >= 11 && hour <= 14) return "Selamat siang";
  if (hour >= 15 && hour <= 17) return "Selamat sore";
  return "Selamat malam";
}
