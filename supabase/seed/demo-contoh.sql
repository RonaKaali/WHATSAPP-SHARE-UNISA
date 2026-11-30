-- DATA CONTOH untuk demo tampilan. Bukan data asli: semua nama diawali "Contoh" dan nomor +62899000001xx.
-- Pasang : jalankan seluruh berkas ini (Supabase SQL Editor).
-- Hapus  : jalankan bagian "HAPUS" di bawah saja.
-- Butuh Program Studi dari study_programs.sql.

-- ===== HAPUS (jalankan bagian ini saja untuk membersihkan) =====
delete from public.contacts where phone_e164 like '+62899000001__' and name like 'Contoh %';
delete from public.labels where name like 'Contoh: %';

-- ===== PASANG =====
insert into public.labels (name) values ('Contoh: Pameran Pendidikan 2026'), ('Contoh: Kunjungan Sekolah'), ('Contoh: Minat Beasiswa');

with p as (select id, name from public.study_programs)
insert into public.contacts (phone_e164, name, contact_type, study_program_id, cohort_year, consent_status, consent_at, consent_source)
select v.phone, v.name, v.ctype, (select id from p where p.name = v.prodi), v.cohort, v.consent,
  case when v.consent = 'unknown' then null else (v.cat || 'T00:00:00+07:00')::timestamptz end,
  case when v.consent = 'unknown' then null else v.src end
from (values
  ('+6289900000101','Contoh Nabila Putri','calon_mahasiswa','Ilmu Keperawatan',2027,'opted_in','2026-10-12','Formulir PMB online'),
  ('+6289900000102','Contoh Rizky Ramadhan','calon_mahasiswa','Perdagangan Internasional',2027,'opted_in','2026-10-20','Pameran pendidikan'),
  ('+6289900000103','Contoh Aulia Rahma','calon_mahasiswa','Kebidanan',2027,'unknown',null,null),
  ('+6289900000104','Contoh Fajar Nugraha','calon_mahasiswa','Desain Komunikasi Visual',2027,'opted_in','2026-11-02','Kunjungan sekolah'),
  ('+6289900000105','Contoh Salsabila Zahra','calon_mahasiswa','Ilmu Keperawatan',2027,'opted_out','2026-11-15','Diminta lewat telepon'),
  ('+6289900000106','Contoh Dimas Pratama','calon_mahasiswa','Pariwisata',2027,'opted_in','2026-11-03','Formulir PMB online'),
  ('+6289900000107','Contoh Keisha Amalia','calon_mahasiswa','Ilmu Keperawatan',2027,'unknown',null,null),
  ('+6289900000108','Contoh Hana Safitri','mahasiswa_baru','Kebidanan',2026,'opted_in','2026-08-01','Data penerimaan mahasiswa baru'),
  ('+6289900000109','Contoh Muhammad Iqbal','mahasiswa_baru','Ilmu Keperawatan',2026,'opted_in','2026-08-01','Data penerimaan mahasiswa baru'),
  ('+6289900000110','Contoh Siti Nurhaliza','mahasiswa_baru','Ners',2026,'unknown',null,null),
  ('+6289900000111','Contoh Annisa Fitri','mahasiswa_baru','Ilmu Keperawatan',2026,'opted_in','2026-08-01','Data penerimaan mahasiswa baru'),
  ('+6289900000112','Contoh Bagas Saputra','mahasiswa_baru','Perdagangan Internasional',2026,'unknown',null,null),
  ('+6289900000113','Contoh Tiara Maharani','unknown',null,null,'unknown',null,null),
  ('+6289900000114','Contoh Yusuf Hidayat','calon_mahasiswa','Desain Komunikasi Visual',2028,'opted_in','2026-11-25','Pesan WhatsApp dari Kontak')
) as v(phone, name, ctype, prodi, cohort, consent, cat, src);

insert into public.contact_labels (contact_id, label_id)
select c.id, l.id from public.contacts c join public.labels l on
  (l.name = 'Contoh: Pameran Pendidikan 2026' and c.phone_e164 in ('+6289900000102','+6289900000106','+6289900000101'))
  or (l.name = 'Contoh: Kunjungan Sekolah' and c.phone_e164 in ('+6289900000104','+6289900000114'))
  or (l.name = 'Contoh: Minat Beasiswa' and c.phone_e164 in ('+6289900000101','+6289900000103'));
