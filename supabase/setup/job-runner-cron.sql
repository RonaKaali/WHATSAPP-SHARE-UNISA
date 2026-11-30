-- Memicu job runner (/api/jobs/run) tiap 10 detik dengan Supabase Cron (ADR 0003).
-- BUKAN migrasi: berisi secret dan alamat aplikasi. Jalankan sekali di Supabase → SQL Editor
-- setelah JOB_RUNNER_SECRET diisi di Vercel. Panduan: docs/setup-kirimdev.md
--
-- Ganti dua nilai di bawah:
--   GANTI_DENGAN_JOB_RUNNER_SECRET  → nilai JOB_RUNNER_SECRET yang sama persis dengan di Vercel
--   https://whatsapp-share-unisa.vercel.app → alamat aplikasi bila berbeda

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Secret disimpan terenkripsi di Supabase Vault, tidak tertulis di definisi cron.
select vault.create_secret('GANTI_DENGAN_JOB_RUNNER_SECRET', 'job_runner_secret', 'Secret untuk /api/jobs/run');

select cron.schedule(
  'job-runner',
  '10 seconds',
  $$
  select net.http_post(
    url := 'https://whatsapp-share-unisa.vercel.app/api/jobs/run',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'job_runner_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Sinkron Template tiap jam (Fase 6): menjadwalkan job sync_templates bila belum ada yang menunggu.
select cron.schedule(
  'sync-templates',
  '7 * * * *',
  $$
  insert into public.jobs (type, dedupe_key) values ('sync_templates', 'sync_templates')
  on conflict (dedupe_key) where status in ('pending', 'running') do nothing;
  $$
);

-- Memeriksa: select * from cron.job_run_details order by start_time desc limit 5;
-- Menghentikan: select cron.unschedule('job-runner'); select cron.unschedule('sync-templates');
-- Mengganti secret: select vault.update_secret((select id from vault.secrets where name = 'job_runner_secret'), 'SECRET_BARU');
