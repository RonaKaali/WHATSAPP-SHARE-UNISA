-- Hasil cek hak akses 1 Desember 2026: tiga tabel masih membawa grant bawaan Supabase untuk `anon`
-- (pengunjung tanpa login). RLS sudah menolak semua barisnya, tetapi grant dicabut agar berlapis.
revoke all on public.profiles from anon;
revoke all on public.audit_log from anon;
-- Catatan migrasi hanya dibaca skrip migrasi (koneksi database langsung), bukan lewat API.
revoke all on public._migrations from anon, authenticated;
