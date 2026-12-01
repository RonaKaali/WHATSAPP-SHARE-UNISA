-- Schema per bidang (keputusan 1 Desember 2026). Migrasi ini hanya membuat schema kosong dan hak aksesnya;
-- tabel dan fungsi dipindah di 0017, setelah schema ini ditambahkan ke Exposed schemas di Supabase
-- (Data API tidak bisa memuat schema yang belum ada).
--
--   pengguna  profil pengguna aplikasi
--   kontak    Kontak, label, Program Studi, riwayat Persetujuan
--   pesan     nomor WhatsApp UNISA, Percakapan, pesan, Template
--   kampanye  Kampanye dan Penerima Kampanye
--   sistem    job, event webhook, heartbeat runner, audit log, pengaturan
--   private   fungsi pembantu RLS & trigger (tidak dibuka ke API)
--
-- Tidak ada grant untuk `anon`: semua akses data butuh login. Keamanan per baris tetap dijaga RLS.

create schema if not exists pengguna;
create schema if not exists kontak;
create schema if not exists pesan;
create schema if not exists kampanye;
create schema if not exists sistem;

grant usage on schema pengguna, kontak, pesan, kampanye, sistem to authenticated, service_role;

-- Objek baru di schema ini: service_role (sistem) selalu bisa memakainya; fungsi tidak otomatis bisa
-- dipanggil siapa pun. Grant untuk `authenticated` tetap ditulis eksplisit per tabel/fungsi.
alter default privileges in schema pengguna, kontak, pesan, kampanye, sistem grant all on tables to service_role;
alter default privileges in schema pengguna, kontak, pesan, kampanye, sistem grant all on sequences to service_role;
alter default privileges in schema pengguna, kontak, pesan, kampanye, sistem revoke execute on functions from public;
alter default privileges in schema pengguna, kontak, pesan, kampanye, sistem grant execute on functions to service_role;
