-- Data awal Program Studi UNISA Bandung.
-- Sumber: https://www.unisa-bandung.ac.id/p/program-studi.html dan https://www.unisa-bandung.ac.id/p/faq.html
-- (diperiksa 30 November 2026). Aman dijalankan berulang: baris yang sudah ada tidak diubah.
-- Nama ditulis tanpa jenjang, karena aplikasi menampilkannya sebagai "<jenjang> <nama>" (mis. "Profesi Ners").
insert into public.study_programs (name, level, faculty) values
  ('Ilmu Keperawatan', 'S1', 'Fakultas Ilmu Kesehatan'),
  ('Ners', 'Profesi', 'Fakultas Ilmu Kesehatan'),
  ('Kebidanan', 'S1', 'Fakultas Ilmu Kesehatan'),
  ('Bidan', 'Profesi', 'Fakultas Ilmu Kesehatan'),
  ('Desain Komunikasi Visual', 'S1', 'Fakultas Sains dan Teknologi'),
  ('Pariwisata', 'S1', 'Fakultas Ekonomi, Bisnis, dan Ilmu Sosial'),
  ('Perdagangan Internasional', 'S1', 'Fakultas Ekonomi, Bisnis, dan Ilmu Sosial')
on conflict (lower(name), level) do nothing;
