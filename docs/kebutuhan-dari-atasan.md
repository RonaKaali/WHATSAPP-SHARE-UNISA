# Kebutuhan dari Atasan & Langkah Pemasangan

Daftar hal yang harus disediakan atasan/UNISA, dan apa yang dilakukan tim setelah menerimanya.
Centang saat sudah diterima atau dipasang. **Nilai rahasia (API key, secret, password) tidak ditulis di
file ini, tidak dikirim lewat chat, dan tidak di-commit ke Git.**

Terakhir diperbarui: 30 November 2026 (Fase 6).

## A. Yang diminta ke atasan

### Kirimdev & WhatsApp (dibutuhkan mulai Fase 5–7, 9–10)

- [ ] **Akun Kirimdev** aktif, nomor WhatsApp UNISA sudah terhubung.
- [ ] **API key Kirimdev** (format `kdv_live_…`). Rahasia.
- [ ] **phone_number_id** nomor WhatsApp UNISA (angka dari Meta, terlihat di dashboard Kirimdev). Bukan rahasia.
- [ ] **Nomor WhatsApp UNISA** yang dipakai (mis. nomor PMB).
- [ ] **Verifikasi bisnis Meta** untuk UNISA. Tanpa ini, nomor baru dibatasi 250 penerima unik per 24 jam
      (naik ke 2.000 setelah verifikasi). Penting sebelum Kampanye besar.
- [ ] **Metode pembayaran di Meta Business Suite**. Biaya pesan Template ditagih Meta, terpisah dari paket Kirimdev.
- [ ] **Template WhatsApp** yang akan dipakai (isi pesan untuk promosi PMB, info Mahasiswa Baru), diajukan
      dan disetujui Meta lewat Kirimdev.

### AI (dibutuhkan mulai Fase 11–12)

- [ ] **API key OpenRouter**. Rahasia.
- [ ] **Model AI** yang dipilih dan **batas biaya bulanan**.
- [ ] **Isi Knowledge Base**: deskripsi tiap Program Studi, FAQ (biaya, jadwal, syarat pendaftaran, beasiswa),
      dan **Link Pendaftaran** PMB resmi.

### Kebijakan & data

- [ ] **Konfirmasi sumber Persetujuan (UU PDP)**: data dari expo/formulir minat harus punya bukti setuju
      menerima promosi sebelum dipakai Kampanye Promosi.
- [ ] **Data Kontak awal** (file CSV/Excel) bila ada, untuk diimpor.

### Infrastruktur (bisa menyusul)

- [ ] **Paket Vercel** untuk institusi: cek apakah perlu Pro.
- [ ] **Email pengirim (SMTP)** untuk undangan pengguna dan reset password (saat ini memakai email bawaan
      Supabase yang dibatasi jumlahnya).
- [ ] **Akses VPS UNISA** dan **domain** (mis. `wa.unisa.ac.id`) untuk Fase 14, pindah dari Vercel.

## B. Yang kita lakukan setelah menerima

Panduan lengkap: [`docs/setup-kirimdev.md`](setup-kirimdev.md).

| Kapan | Langkah | Siapa |
|---|---|---|
| Setelah terima API key Kirimdev & phone_number_id | Daftarkan phone_number_id ke database (`whatsapp_accounts`) | Claude bisa langsung, cukup kirim phone_number_id |
| | Buat `JOB_RUNNER_SECRET` (satu perintah di terminal) | Kamu |
| | Buat langganan webhook Kirimdev; simpan `initial_secret` (hanya tampil sekali) | Kamu (perintah PowerShell sudah disiapkan) |
| | Isi environment variable di Vercel, lalu Redeploy | Kamu |
| | Jalankan `supabase/setup/job-runner-cron.sql` di Supabase SQL Editor | Kamu |
| | Kirim pesan uji ke nomor UNISA, cek Inbox | Kamu + Claude |
| Setelah terima API key OpenRouter | Isi `OPENROUTER_API_KEY` di Vercel, Redeploy | Kamu |

### Environment variable di Vercel (Settings → Environment Variables → Production)

| Nama | Isi | Status |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL Supabase | Sudah terpasang |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key Supabase | Sudah terpasang |
| `SUPABASE_SECRET_KEY` | Secret key Supabase | Sudah terpasang |
| `NEXT_PUBLIC_APP_URL` | `https://whatsapp-share-unisa.vercel.app` | Sudah terpasang |
| `KIRIMDEV_API_KEY` | API key Kirimdev | **Menunggu atasan** |
| `KIRIMDEV_WEBHOOK_SECRETS` | `initial_secret` dari langganan webhook | **Menunggu atasan** |
| `JOB_RUNNER_SECRET` | Dibuat sendiri (langkah 1 panduan) | Bisa dibuat kapan saja |
| `OPENROUTER_API_KEY` | API key OpenRouter | **Menunggu atasan** |

### Secret GitHub Actions (Settings → Secrets and variables → Actions)

| Nama | Status |
|---|---|
| `SUPABASE_TEST_URL`, `SUPABASE_TEST_PUBLISHABLE_KEY`, `SUPABASE_TEST_SERVICE_ROLE_KEY`, `SUPABASE_TEST_DATABASE_URL` | Sudah terpasang |

**Tugas tertunda:** ganti password database Supabase (sempat tertulis di chat), lalu perbarui
`SUPABASE_TEST_DATABASE_URL` di GitHub dan `DATABASE_URL` di `.env.local`.

## C. Catatan per fase

### Fase 6 — Sinkron Template (selesai dibangun, menunggu atasan)

Dibutuhkan dari atasan:
- API key Kirimdev dan phone_number_id (lihat bagian A).
- **Template WhatsApp** dibuat dan diajukan ke Meta **di dashboard Kirimdev** (aplikasi tidak membuat Template).
  Minimal: satu Template **Marketing** untuk promosi PMB dan satu Template **Utility** untuk info Mahasiswa Baru.
  Pakai `{{1}}`, `{{2}}`, … untuk bagian yang diisi per Kontak (mis. nama, Program Studi).

Yang kamu lakukan setelah menerima:
1. Isi `KIRIMDEV_API_KEY` di Vercel, lalu Redeploy.
2. Kirim phone_number_id ke Claude untuk didaftarkan (atau jalankan SQL di `docs/setup-kirimdev.md` langkah 2).
3. Buka menu **Template** → **Sinkron sekarang**. Template yang disetujui tampil "Bisa dipakai".
4. Sinkron otomatis tiap jam aktif setelah skrip `supabase/setup/job-runner-cron.sql` dijalankan.

Belum bisa dipastikan tanpa key asli: format isi Template dari Kirimdev (aplikasi membaca komponen BODY
gaya Meta, atau `content` bila ada) dan header `Retry-After` saat dibatasi (bila tidak ada, aplikasi menunggu 60 detik).

## D. Status fase

| Fase | Bisa dikerjakan sekarang? | Butuh dari atasan untuk aktif |
|---|---|---|
| 1–4 | Selesai | — |
| 5 Webhook & Inbox baca-saja | Selesai, belum aktif | Kirimdev (bagian A) |
| 6 Sinkron Template | **Selesai dibangun & teruji** (dengan Kirimdev tiruan), belum aktif | API key Kirimdev, phone_number_id, Template yang sudah disetujui Meta |
| 7 Inbox Staf CS | Dibangun dengan Kirimdev palsu | API key Kirimdev |
| 8 Penghapusan Data Kontak | **Ya, penuh** | — |
| 9–10 Kampanye | Dibangun dengan Kirimdev palsu | Kirimdev, Template, verifikasi bisnis Meta, pembayaran Meta |
| 11 Knowledge Base & Uji AI | Ya (halaman uji AI butuh key) | OpenRouter, isi Knowledge Base |
| 12 Balasan AI Otomatis | Dibangun dengan AI palsu | OpenRouter, Kirimdev |
| 13 Dashboard & Pemantauan | Ya | — |
| 14 Produksi & VPS | Sebagian | VPS, domain |
