-- Jeda job runner produksi selama test database berjalan.
--
-- Test otomatis memakai project Supabase yang sama dengan produksi (keputusan 7 Desember 2026). Selama test
-- berjalan, runner produksi tidak boleh mengambil job buatan test. Setup test mengisi kolom ini (sekarang + 20
-- menit) dan mengosongkannya lagi di akhir; bila test berhenti di tengah jalan, runner kembali berjalan sendiri
-- setelah waktu itu lewat.
alter table sistem.ai_settings add column if not exists runner_paused_until timestamptz;

comment on column sistem.ai_settings.runner_paused_until is
  'Job runner produksi (/api/jobs/run) tidak mengambil job sampai waktu ini. Diisi setup test database.';
