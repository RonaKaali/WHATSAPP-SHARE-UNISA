/** Sumber waktu. Kode bisnis tidak memanggil `new Date()` langsung, agar bisa diuji dengan jam palsu. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
