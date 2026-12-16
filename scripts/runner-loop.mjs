// Pemicu job runner untuk VPS (menggantikan Supabase Cron). Jalankan lewat PM2: ecosystem.config.cjs.
// Satu permintaan pada satu waktu, jeda 10 detik antar permintaan, jadi pemicuan tidak pernah bertumpuk.
const base = process.env.RUNNER_BASE_URL ?? "http://127.0.0.1:3000";
const secret = process.env.JOB_RUNNER_SECRET;
const intervalMs = Number(process.env.RUNNER_INTERVAL_MS ?? 10_000);

if (!secret || secret.length < 32) {
  console.error("JOB_RUNNER_SECRET belum diisi atau kurang dari 32 karakter.");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

for (;;) {
  try {
    const res = await fetch(`${base}/api/jobs/run`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(65_000),
    });
    if (!res.ok) console.error(`runner membalas ${res.status}`);
  } catch (error) {
    console.error(`runner gagal dipanggil: ${error instanceof Error ? error.message : error}`);
  }
  await sleep(intervalMs);
}
