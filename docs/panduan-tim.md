# Panduan Tim: Mulai Ikut Mengerjakan UNISA WhatsApp Hub

Untuk anggota tim yang melanjutkan pekerjaan. Baca sampai habis sebelum commit pertama; bagian **Aturan penting**
mencegah kesalahan yang langsung mengenai data produksi.

Terakhir diperbarui: 9 Desember 2026. Status proyek: Fase 1–13 selesai, Fase 14 belum dimulai
(lihat [Sisa pekerjaan](#5-sisa-pekerjaan-dan-pembagian)).

## 1. Akses yang perlu diberikan pemilik proyek

Pemilik (akun `RonaKaali` / `ronafatahilah@gmail.com`) memberi akses ini satu per satu. **Rahasia (API key, secret,
password database) tidak pernah dikirim lewat grup chat, email biasa, atau commit Git**; kirim langsung per orang
(mis. pesan pribadi yang dihapus setelah disalin, atau password manager bersama).

| Akses | Untuk apa | Cara memberi (oleh pemilik) | Wajib? |
|---|---|---|---|
| GitHub `RonaKaali/WHATSAPP-SHARE-UNISA` | Repo utama; Vercel dan CI terhubung ke sini | Repo → Settings → Collaborators → Add people (role **Write**) | Ya |
| GitHub `REDIGMA-Team/UNISA` | Salinan repo milik Redigma (ikut di-push) | Admin organisasi REDIGMA-Team menambahkan anggota | Opsional |
| Supabase (org `ronafatahilah@gmail.com's Org`, project **Unisa Bandung**) | Melihat tabel, log, SQL Editor | Supabase → Organization → Team → Invite, role **Developer** | Untuk yang mengurus database |
| Isi `.env.local` dan `.env.test.local` | Menjalankan aplikasi dan test di laptop | Kirim langsung per orang (lihat atas) | Ya, untuk developer |
| Vercel | Deploy otomatis | Paket Hobby tidak bisa menambah anggota. Tidak perlu: setiap push ke `main` di repo utama otomatis di-deploy | Tidak |
| Kirimdev (`app.kirimdev.com`) | Dashboard WhatsApp, webhook, API key | Akun milik atasan (`universitasbandungaisyiyah@gmail.com`); minta ke atasan bila perlu | Hanya yang mengurus WhatsApp |
| Aplikasi (whatsapp-share-unisa.vercel.app) | Mencoba fitur | Admin membuat akun di menu **Pengguna** | Ya |
| Project Claude "UNISA" (claude.ai) | Riwayat percakapan & dokumen kebutuhan | Hanya bisa dibagikan bila akun Claude memakai paket Team/Enterprise. Semua dokumen penting juga ada di repo (bagian 4) | Tidak |

## 2. Menyiapkan laptop

Butuh **Node.js 22+**, **pnpm 10** (`corepack enable`), dan Git. Tanpa Docker.

```bash
git clone https://github.com/RonaKaali/WHATSAPP-SHARE-UNISA.git
cd WHATSAPP-SHARE-UNISA
pnpm install
```

1. Buat `.env.local` dari `.env.example`, isi dengan nilai dari pemilik. Minimal untuk menjalankan aplikasi:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`. Biarkan
   `KIRIMDEV_API_KEY` dan `OPENROUTER_API_KEY` **kosong** di laptop kecuali benar-benar sedang menguji pengiriman,
   supaya tidak ada pesan WhatsApp sungguhan terkirim dari laptop.
2. Buat `.env.test.local` (untuk test database), isi `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` dari pemilik.
3. Jalankan:

```bash
pnpm dev          # http://localhost:3000, login dengan akun dari menu Pengguna
pnpm lint && pnpm typecheck
pnpm test         # unit + database (±9 menit; lihat aturan 3 di bawah)
```

Kalau memakai **Claude Code** di repo ini: ia otomatis membaca `CLAUDE.md` dan `AGENTS.md`. Minta ia membaca
`plans/whatsapp-unisa.md` dan dokumen ini sebelum mulai.

## 3. Aturan penting

1. **Hanya ada satu database Supabase, dan itu produksi.** Aplikasi di laptop, test otomatis, dan CI semuanya
   memakai project `Unisa Bandung` (keputusan 7 Desember 2026). Jangan menghapus atau mengubah data lewat
   SQL Editor/Table Editor kecuali memang tugasnya, dan selalu cek dua kali.
2. **Migrasi database langsung kena produksi.** CI menjalankan `pnpm db:migrate` di **setiap push dan setiap pull
   request**, termasuk PR yang belum di-merge. Jadi migrasi baru sudah aktif di produksi sejak branch-nya di-push.
   Karena itu:
   - Diskusikan dulu perubahan skema dengan pemilik sebelum push.
   - Jangan pernah mengubah migrasi yang sudah ada; selalu tambah file baru `supabase/migrations/00NN_nama.sql`
     (nomor berikutnya setelah yang terakhir; saat ini terakhir `0028`).
   - Migrasi harus aman untuk kode lama yang masih berjalan (tambah kolom/fungsi; jangan hapus/ganti nama yang
     masih dipakai).
   - Setelah menambah migrasi: perbarui `src/lib/supabase/database.types.ts` (`pnpm db:types`) dan
     `docs/database-schema.md`.
3. **Selama test database berjalan, job runner produksi dijeda otomatis** (maksimal 20 menit) supaya tidak
   mengambil data test. Akibatnya pesan WhatsApp masuk bisa tertunda beberapa menit. Jangan menjalankan
   `pnpm test` berulang-ulang tanpa perlu; untuk iterasi cepat pakai `pnpm vitest run --project unit` atau satu
   file test.
4. **Test hanya boleh membuat lalu menghapus datanya sendiri**: nomor `+62811…` acak, akun
   `@test.unisa-wa-hub.invalid`, nama berawalan "Uji". Ikuti pola di file `*.db.test.ts` yang sudah ada.
5. **Jangan commit rahasia.** `.env*` (kecuali `.env.example`) sudah di-`.gitignore`. Stage file satu per satu
   (`git add path/file`), jangan `git add .`. Jangan commit file logo mentah `LOGO UNISA.jpe` dan folder `.agents`.
6. **Alur kerja Git:** buat branch per tugas (`fitur/…`, `perbaikan/…`), buka pull request ke `main`, tunggu CI hijau
   dan review pemilik, baru merge. Push ke `main` = langsung deploy ke aplikasi yang dipakai.
   Pemilik juga mem-push `main` ke repo `REDIGMA-Team/UNISA` (`git push redigma main`).
7. **Teks antarmuka bahasa Indonesia**, memakai istilah di `GLOSSARY.md` (mis. Kontak, Kampanye, Percakapan, Staf CS).
   Setiap teks baru dibungkus `t("…")` (server: `getT`, client: `useT`) dan diberi terjemahan Inggris di
   `src/i18n/en.ts` (kunci = teks Indonesia persis). Bentuk tunggal/jamak: `"satu||banyak"` dengan isian `{n}`.
8. **Next.js versi 16** berbeda dari yang umum dikenal; baca panduan di `node_modules/next/dist/docs/` sebelum
   mengubah routing, proxy, atau cache (lihat `AGENTS.md`).
9. Jangan mewarnai ulang logo UNISA; warna resmi ada di `palet-warna-unisa-bandung.md`.

## 4. Peta dokumen

| Dokumen | Isi |
|---|---|
| `plans/prd-whatsapp-unisa.md` | Kebutuhan produk (apa dan untuk siapa) |
| `plans/whatsapp-unisa.md` | Rencana 14 fase + kriteria selesai tiap fase (yang tercentang sudah teruji) |
| `docs/kebutuhan-dari-atasan.md` | Yang masih ditunggu dari atasan, status pemasangan Kirimdev/OpenRouter, error 131031 |
| `docs/setup-kirimdev.md` | Cara memasang Kirimdev, webhook, dan cron job runner |
| `docs/database-schema.md` | Tabel, relasi, hak akses (RLS), fungsi database |
| `docs/adr/` | Keputusan arsitektur dan alasannya |
| `GLOSSARY.md` | Istilah resmi yang dipakai di aplikasi dan kode |
| `docs/draf-template-whatsapp.md` | Isi 7 draf Template WhatsApp |

Struktur kode singkat: halaman di `src/app/(app)/…`, logika murni (mudah dites) di `src/domain/`, akses database
dan integrasi di `src/server/` (`adapters/` = Kirimdev, OpenRouter; `jobs/` = job runner), database di
`supabase/migrations/`.

## 5. Sisa pekerjaan dan pembagian

| # | Pekerjaan | Jenis | Siapa yang cocok | Bergantung pada |
|---|---|---|---|---|
| 1 | Bereskan akun WhatsApp Bisnis di Meta (error 131031), lalu uji kirim balasan dari Inbox | Non-kode | Yang memegang akun Meta Business UNISA, bersama atasan | Atasan |
| 2 | Pantau persetujuan 7 Template; perbaiki & ajukan ulang bila ditolak | Non-kode + kecil | Siapa saja (menu Template) | Nomor 1 |
| 3 | Kirim Uji Kampanye ke nomor tim, lalu Kampanye kecil pertama | Uji | Siapa saja (Admin) | Nomor 1–2 |
| 4 | Pasang OpenRouter, pilih model, uji 20+ pertanyaan di Uji coba AI, rapikan Knowledge Base, nyalakan Balas otomatis | Konfigurasi + konten | 1 orang konten PMB + 1 developer | API key OpenRouter dari atasan |
| 5 | Periksa isi Knowledge Base dengan bagian PMB (biaya & jadwal 2027/2028, data yang tidak konsisten) | Konten | Non-developer | Atasan/PMB |
| 6 | Cek tampilan Dashboard dan Integrasi (Fase 13) di HP dan laptop; laporkan/perbaiki yang janggal | Uji + kode kecil | Developer frontend | — |
| 7 | **Fase 14: pindah ke VPS UNISA** (server, domain `wa.unisa.ac.id` atau sejenis, HTTPS, cadangan database, pemantauan) — kriteria di `plans/whatsapp-unisa.md` | Kode + infrastruktur | Developer yang paham server Linux | Akses VPS & domain dari atasan |
| 8 | Opsional: project Supabase terpisah untuk test (menghilangkan aturan 1–3) | Infrastruktur | Pemilik | Keputusan pemilik |

Langkah terperinci nomor 1, 4, dan 5 ada di `docs/kebutuhan-dari-atasan.md`.
