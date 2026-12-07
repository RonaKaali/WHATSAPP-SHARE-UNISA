# Kebutuhan dari Atasan & Langkah Pemasangan

Daftar hal yang harus disediakan atasan/UNISA, dan apa yang dilakukan tim setelah menerimanya.
Centang saat sudah diterima atau dipasang. **Nilai rahasia (API key, secret, password) tidak ditulis di
file ini, tidak dikirim lewat chat, dan tidak di-commit ke Git.**

Terakhir diperbarui: 7 Desember 2026 (Kirimdev tersambung ke aplikasi; nomor WhatsApp UNISA terhubung; pesan
masuk sudah tampil di Inbox; balasan masih ditolak Meta dengan error 131031).

## Ringkasan: yang masih dibutuhkan sekarang (7 Desember 2026)

| # | Yang dibutuhkan | Dari siapa | Kenapa penting |
|---|---|---|---|
| 1 | **Selesaikan pengaturan akun WhatsApp Bisnis di Meta** sampai error 131031 hilang (lihat bagian "Error 131031" di bawah) | Atasan / pemegang akun Meta Business UNISA | Tanpa ini aplikasi **tidak bisa mengirim pesan apa pun**: balasan staf, Kampanye, dan balasan AI semuanya ditolak Meta. Kemungkinan besar juga yang membuat 7 Template tertahan. |
| 2 | **Persetujuan 7 Template** oleh Meta (sudah diajukan 7 Desember) | Meta (otomatis), dicek atasan | Kampanye hanya bisa memakai Template yang disetujui. |
| 3 | **Metode pembayaran di Meta Business Suite** | Atasan | Pesan Template (Kampanye) ditagih Meta. |
| 4 | **Verifikasi bisnis Meta** (NIB/akta, situs resmi) | Atasan | Batas 250 penerima/hari naik ke 2.000+; sering juga membuka akun yang dibatasi. |
| 5 | **API key OpenRouter** + saldo kredit, **model AI**, **batas biaya bulanan** | Atasan | Untuk Uji coba AI dan Balasan AI Otomatis (Fase 11–12). |
| 6 | **Persetujuan isi Knowledge Base & 7 draf Template** (sudah disiapkan) | Atasan | Fakta biaya/jadwal PMB 2027/2028 belum diumumkan di situs resmi. |
| 7 | **Akun Staf CS** (nama + email tim PMB/akademik) | Atasan | Staf membalas chat lewat Inbox. |
| 8 | Konfirmasi **sumber Persetujuan (UU PDP)** dan **data Kontak awal** | Atasan | Syarat sebelum Kampanye Promosi. |
| 9 | VPS + domain (Fase 14), SMTP untuk "Lupa password" | Atasan | Bisa menyusul. |

### Error 131031 "Business Account locked" (ditemukan 7 Desember 2026)

Uji pertama: pesan "halo" dari HP calon mahasiswa **berhasil masuk** ke Inbox, tetapi balasan staf **ditolak Meta**
dengan kode **131031**. Aplikasi dan Kirimdev sudah benar; yang menolak adalah Meta. Arti kode ini: akun
WhatsApp Business **dibatasi Meta** (pelanggaran kebijakan / pengaturan akun belum selesai), atau **PIN
verifikasi dua langkah** nomor tidak cocok saat pendaftaran nomor. Di Kirimdev → Chats juga ada pesan otomatis
dari "WhatsApp Business": **"Continue setting up your account"**, tanda pendaftaran di Meta belum selesai.

Langkah perbaikan (oleh pemegang akun Meta Business UNISA):
1. Buka pesan **"Continue setting up your account"** (Kirimdev → Chats) dan selesaikan langkahnya (nama
   tampilan, data bisnis, metode pembayaran).
2. **business.facebook.com → WhatsApp Manager**: cek akun dan nomor +62 896-1159-0030. Ada label
   dibatasi/restricted? Nama tampilan sudah disetujui? Cek juga **Business Support Home** (Account Quality)
   untuk pelanggaran.
3. Bila tidak ada pelanggaran: kemungkinan PIN verifikasi dua langkah. Matikan verifikasi dua langkah nomor di
   WhatsApp Manager, **daftarkan ulang nomor** (lewat Kirimdev: tombol **Sync Meta** / **Kelola** di kartu nomor,
   atau minta **Dukungan Kirimdev** dengan menyebut error 131031 dan phone_number_id `1450780228127393`), lalu
   nyalakan lagi verifikasi dua langkah.
4. Bila dibatasi karena kebijakan: ajukan **verifikasi bisnis** atau banding di Business Support Home.
5. Setelah beres: di Inbox, klik **Kirim ulang** pada pesan yang gagal (tidak akan terkirim dobel), lalu
   menu **Template → Sinkron sekarang** untuk melihat status persetujuan Template.

### Status pemasangan (7 Desember 2026)

| Bagian | Status |
|---|---|
| Akun Kirimdev | Ada (`universitasbandungaisyiyah@gmail.com`) |
| Nomor WhatsApp UNISA | **+62 896-1159-0030**, Cloud API (Embedded Signup), phone_number_id `1450780228127393`, terdaftar di aplikasi. Nomor ini tidak bisa lagi dipakai di aplikasi WhatsApp di HP; semua chat lewat Inbox. |
| API key Kirimdev di Vercel | Terpasang dan bekerja (sinkron Template berhasil) |
| Webhook Kirimdev | Aktif (message.received, message.status, message.sent), secret terpasang di Vercel, terbukti menerima pesan |
| Job runner (cron Supabase tiap 10 detik) | Berjalan, dijawab 200 |
| Sinkron Template tiap jam | Berjalan; 7 draf sudah diajukan ke Meta, status menunggu persetujuan |
| Data demo Inbox | Sudah dihapus |
| Pesan masuk → Inbox | **Berhasil** |
| Balasan keluar | **Ditolak Meta (131031)** |
| OpenRouter / Balasan AI | Belum (menunggu API key) |

**Email utama aplikasi: `universitasbandungaisyiyah@gmail.com`.** Dipakai untuk akun Kirimdev (dibuat atasan,
2 Desember 2026) dan sebagai akun Admin utama aplikasi. Akun Admin ini sudah dibuat tanpa password; password
diatur sendiri lewat menu Pengguna → **Atur password** (masuk dulu dengan akun Admin lama), lalu akun Admin lama
`adminunisa@gmail.com` bisa dihapus dari menu yang sama.

## A. Yang diminta ke atasan

### Kirimdev & WhatsApp (dibutuhkan mulai Fase 5–7, 9–10)

- [x] **Akun Kirimdev** dibuat atasan dengan email `universitasbandungaisyiyah@gmail.com` (2 Desember 2026).
- [x] Nomor WhatsApp UNISA **terhubung** di akun Kirimdev itu (7 Desember 2026, Cloud API).
- [x] **API key Kirimdev** dibuat dan dipasang di Vercel (5 Desember 2026).
- [x] **phone_number_id**: `1450780228127393`.
- [x] **Nomor WhatsApp UNISA**: +62 896-1159-0030.
- [ ] **Akun WhatsApp Bisnis di Meta tidak dibatasi** (error 131031, lihat Ringkasan di atas).
- [ ] **Verifikasi bisnis Meta** untuk UNISA. Tanpa ini, nomor baru dibatasi 250 penerima unik per 24 jam
      (naik ke 2.000 setelah verifikasi). Penting sebelum Kampanye besar.
- [ ] **Metode pembayaran di Meta Business Suite**. Biaya pesan Template ditagih Meta, terpisah dari paket Kirimdev.
- [ ] **Template WhatsApp** disetujui Meta. 7 draf sudah diajukan otomatis lewat aplikasi (7 Desember 2026),
      status menunggu persetujuan.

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
- [ ] **Email pengirim (SMTP)** untuk reset password lewat "Lupa password" (saat ini memakai email bawaan
      Supabase yang dibatasi jumlahnya). Tidak lagi dibutuhkan untuk menambah pengguna: sejak 2 Desember 2026
      Admin membuat akun langsung dengan password awal, tanpa email undangan.
- [ ] **Akses VPS UNISA** dan **domain** (mis. `wa.unisa.ac.id`) untuk Fase 14, pindah dari Vercel.

## B. Yang kita lakukan setelah menerima

> Data demo Inbox (1 Desember 2026) sudah dihapus pada 7 Desember 2026 sebelum nomor asli didaftarkan.

Panduan lengkap: [`docs/setup-kirimdev.md`](setup-kirimdev.md).

| Kapan | Langkah | Siapa |
|---|---|---|
| Kirimdev & WhatsApp | Daftarkan phone_number_id, `JOB_RUNNER_SECRET`, webhook, environment variable, cron | **Selesai 5–7 Desember 2026** |
| | Kirim pesan uji ke nomor UNISA, cek Inbox | **Masuk berhasil; balasan menunggu perbaikan 131031** |
| Setelah error 131031 beres | Klik Kirim ulang di Inbox; Template → Sinkron sekarang; uji Kirim Uji Kampanye ke nomor tim | Kamu + Claude |
| Setelah terima API key OpenRouter | Langkah "OpenRouter" di bawah | Kamu + Claude |

### OpenRouter (AI) — langkah lengkap setelah atasan memberi akses

1. Atasan membuat akun di **openrouter.ai** (boleh pakai email utama), mengisi **kredit** (Credits → Add
   credits), dan mengatur **batas pemakaian** per key (Keys → Create key → isi *Credit limit*).
2. Buat API key (format `sk-or-…`). Rahasia: tempel langsung ke Vercel → Environment Variables (Production)
   dengan nama `OPENROUTER_API_KEY`, lalu **Redeploy**. Jangan kirim ke chat.
3. Pilih **model** (salin ID dari openrouter.ai/models, mis. model kelas "mini/flash" yang murah). Knowledge Base
   sekitar ±6.000 token per panggilan, jadi model murah sangat menghemat biaya.
4. Aplikasi → **Pengaturan AI**: isi Model (ganti nilai uji `uji/model-e2e` yang masih tersimpan), cek Link
   Pendaftaran dan Gaya Bahasa. Biarkan **Balas otomatis** mati dulu.
5. **Uji coba AI**: tanyakan 10–20 pertanyaan umum calon mahasiswa (biaya, jadwal, beasiswa, prodi). Bila AI sering
   mengalihkan ke staf, berarti informasinya belum ada di Knowledge Base.
6. Setelah puas dan error 131031 sudah beres: nyalakan **Balas otomatis dengan AI**, kirim pesan dari HP, tunggu
   ±10 detik, cek balasan.
7. Pantau biaya di Dashboard (kartu "Biaya AI bulan ini") dan di dashboard OpenRouter. Menu **Integrasi** punya tombol
   **Uji API key** untuk OpenRouter dan Kirimdev. Matikan "Balas otomatis" kapan saja.

### Environment variable di Vercel (Settings → Environment Variables → Production)

| Nama | Isi | Status |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL Supabase | Sudah terpasang |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key Supabase | Sudah terpasang |
| `SUPABASE_SECRET_KEY` | Secret key Supabase | Sudah terpasang |
| `NEXT_PUBLIC_APP_URL` | `https://whatsapp-share-unisa.vercel.app` | Sudah terpasang |
| `KIRIMDEV_API_KEY` | API key Kirimdev | Sudah terpasang (5 Desember 2026) |
| `KIRIMDEV_WEBHOOK_SECRETS` | Secret webhook Kirimdev | Sudah terpasang (5 Desember 2026) |
| `JOB_RUNNER_SECRET` | Dibuat sendiri, sama dengan di Supabase Vault | Sudah terpasang (5 Desember 2026) |
| `OPENROUTER_API_KEY` | API key OpenRouter (Fase 11) | **Menunggu atasan** |

### Secret GitHub Actions (Settings → Secrets and variables → Actions)

| Nama | Status |
|---|---|
| `SUPABASE_TEST_URL`, `SUPABASE_TEST_PUBLISHABLE_KEY`, `SUPABASE_TEST_SERVICE_ROLE_KEY`, `SUPABASE_TEST_DATABASE_URL` | Sudah terpasang |

**Tugas tertunda:**
- Ganti password database Supabase (sempat tertulis di chat), lalu perbarui `SUPABASE_TEST_DATABASE_URL`
  di GitHub dan `DATABASE_URL` di `.env.local`.
- Ganti password akun Admin produksi dengan password yang kuat (minimal 12 karakter). Password sekarang
  pendek dan sudah dipakai di skrip uji.

### Temuan audit 1 Desember 2026 (perlu keputusan)

- **1 Desember siang: data uji bocor ke produksi dan sudah dibersihkan.** Setelah pemisahan schema, test
  sempat tidak membersihkan datanya (101 Kontak, 30 Program Studi "uji-prodi…", 15 label). Semua data uji
  sudah dihapus atas persetujuan; database kini hanya berisi akun Admin UNISA, 7 Program Studi asli, dan
  pengaturan. Test sekarang dicek tidak meninggalkan data, dan test yang menonaktifkan semua Admin lain
  dilewati selama masih memakai database produksi. Akun lain yang dulu terlihat di menu Pengguna adalah akun
  uji sementara (`@test.unisa-wa-hub.invalid`), bukan akun nyata.
- **Test memakai database produksi.** Project Supabase test dan produksi saat ini sama. Test hanya menghapus
  datanya sendiri, jadi data asli aman, tetapi `audit_log` produksi berisi ±670 catatan dari akun uji.
  Usul: buat **project Supabase kedua khusus test** (paket gratis Supabase mengizinkan 2 project), pindahkan
  secret GitHub `SUPABASE_TEST_*` dan `.env.test.local` ke project itu, lalu bersihkan catatan uji dari
  produksi. Perlu izin atasan bila organisasi Supabase memakai paket berbayar.
- **Perlindungan password bocor** (Supabase Auth → Password security) masih mati. Nyalakan bila paket
  Supabase mendukung.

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

### Fase 7 — Inbox Staf CS (selesai dibangun, menunggu atasan)

Yang sudah jalan: tab Menunggu staf / Milik saya / Semua (Admin), Ambil Percakapan (tidak bisa diambil dua staf
sekaligus), balas teks saat Jendela Layanan terbuka, kirim Template saat tertutup, status pesan
(Mengirim → Terkirim → Diterima → Dibaca, atau Gagal + alasan + Kirim ulang), Selesaikan, Kembalikan ke Mode AI,
Admin Alihkan ke staf, pesan baru muncul tanpa muat ulang, panel profil Kontak.

Dibutuhkan dari atasan:
- API key Kirimdev dan phone_number_id (sama dengan Fase 5–6). Tanpa ini, balasan staf tersimpan lalu ditandai
  Gagal dengan alasan "API key Kirimdev belum dipasang".
- Template yang sudah disetujui Meta, untuk membalas Kontak yang Jendela Layanannya sudah tertutup (lebih dari 24 jam).
- Akun **Staf CS** untuk tim PMB/akademik (nama + email), dibuat Admin di menu Pengguna.

Yang kamu lakukan setelah menerima:
1. Langkah Fase 5–6 di atas (API key, phone_number_id, webhook, `JOB_RUNNER_SECRET`, skrip cron), lalu Redeploy.
2. Tidak ada environment variable baru untuk Fase 7.
3. Uji: kirim pesan WhatsApp dari HP ke nomor UNISA → muncul di **Menunggu staf** → Ambil → balas → cek balasan
   sampai di HP dan centang berubah jadi Dibaca.

Catatan: selama "Balas otomatis" di Pengaturan AI mati, semua pesan masuk yang belum dibalas masuk antrian
Menunggu staf. Setelah dinyalakan (Fase 12), hanya Percakapan yang dialihkan AI ke staf yang masuk antrian.

### Fase 9 — Kampanye: Susun & Uji (selesai dibangun)

Yang sudah jalan: menu **Kampanye** (Admin) → Buat Kampanye: nama, jenis (Promosi/Informasi), Template + isian
`{{n}}` dari data Kontak dengan teks pengganti, Filter Audiens (jenis, Program Studi, Angkatan, label, Kontak
tertentu), Brief Kampanye, jumlah penerima langsung berubah saat filter diubah, alasan Kontak dikecualikan,
pratinjau pesan, peringatan batas harian & Template Marketing di Kampanye Informasi, simpan draft, **Kirim Uji**
ke 1–5 nomor internal. Pesan masuk "STOP"/"BERHENTI" kini membuat Kontak Berhenti Berlangganan dan dibalas
satu pesan konfirmasi otomatis.

Dibutuhkan dari atasan:
- API key Kirimdev, phone_number_id, dan Template yang sudah disetujui (sama dengan Fase 6–7).
- **1–5 nomor WhatsApp internal UNISA** untuk Kirim Uji (mis. HP tim PMB).
- Persetujuan isi **pesan konfirmasi Berhenti Berlangganan**. Isi sementara: "Baik, nomor Anda sudah kami
  keluarkan dari daftar promosi UNISA. Anda tetap bisa menghubungi kami lewat nomor ini kapan saja."
  (bisa diubah di pengaturan saat Fase 11).
- Konfirmasi **Kata Kunci Berhenti**: sementara `STOP` dan `BERHENTI`.
- **Batas harian** penerima: sementara 250 (batas nomor WhatsApp yang belum terverifikasi). Naikkan setelah
  verifikasi bisnis Meta.

Yang kamu lakukan setelah menerima: tidak ada environment variable baru. Setelah Kirimdev aktif, buat draft
Kampanye lalu Kirim Uji ke nomor tim untuk memeriksa tampilannya.

### Fase 10 — Kampanye: Kirim & Pantau (selesai dibangun, menunggu atasan)

Yang sudah jalan: di draft Kampanye, tombol **Kirim sekarang** dan **Jadwalkan** (tanggal & jam WIB) dengan
konfirmasi jumlah penerima. Penerima dibekukan saat pengiriman mulai. Pengiriman berjalan bertahap sesuai laju
(sementara 60 pesan/menit per nomor), tidak pernah mengirim dua kali ke orang yang sama walau server berhenti di
tengah jalan. Halaman Kampanye menampilkan kemajuan langsung (Terkirim, Diterima, Dibaca, Dibalas, Gagal,
Dilewati), tombol **Jeda / Lanjutkan / Batalkan / Batalkan jadwal**, **Kirim ulang yang gagal sementara**, daftar
gagal dengan alasan + saring + **Unduh CSV**. Kampanye dijeda otomatis dengan alasan yang jelas bila API key
belum dipasang, Template dihentikan Meta, atau batas harian WhatsApp tercapai. Pesan Kampanye muncul di Inbox
bertanda "Kampanye", dan profil Kontak menampilkan Kampanye yang pernah diterima. Balasan Kontak dalam 7 hari
dihitung sebagai "Dibalas".

Dibutuhkan dari atasan (selain Fase 6–9):
- **Verifikasi bisnis Meta** dan **metode pembayaran di Meta Business Suite** (bagian A) sebelum Kampanye
  ke banyak penerima. Tanpa verifikasi, WhatsApp membatasi 250 penerima unik per 24 jam.
- Keputusan **laju kirim** (sementara 60 pesan/menit) dan **masa atribusi balasan** (sementara 7 hari). Bisa
  diubah di pengaturan saat Fase 11.

Yang kamu lakukan setelah menerima:
1. Saat membuat langganan webhook Kirimdev, sertakan event **`message.sent`** (sudah ada di
   `docs/setup-kirimdev.md`). Event ini memberi ID WhatsApp pesan agar status Diterima/Dibaca cocok.
   Bila langganan sudah dibuat tanpa event ini, tambahkan lewat dashboard Kirimdev.
2. Pastikan skrip `supabase/setup/job-runner-cron.sql` sudah dijalankan. **Tanpa cron, Kampanye berstatus
   "Sedang dikirim" tetapi tidak ada pesan yang terkirim**, dan Kampanye terjadwal tidak mulai.
3. Uji pertama: Kampanye ke 2–3 Kontak tim (bukan calon mahasiswa), cek pesan sampai dan angka di halaman
   Kampanye berubah.

Belum bisa dipastikan tanpa key asli (ADR 0006): apakah respons kirim Kirimdev langsung memuat ID WhatsApp
(`wamid`). Aplikasi sudah menangani keduanya: dengan atau tanpa `wamid`, status dicocokkan lewat ID Kirimdev.

### Fase 11 — Knowledge Base & Uji AI (selesai dibangun, menunggu atasan)

Yang sudah jalan: menu **Knowledge Base** dengan tab **Program Studi** (kini ada "Deskripsi untuk AI" per
Program Studi), **FAQ** per kategori (PMB, Biaya, Beasiswa, Daftar ulang, Orientasi, Umum), dan **Catatan**.
Semua bisa diaktifkan/nonaktifkan; yang nonaktif tidak dipakai AI. Menu **Pengaturan AI**: balas otomatis
nyala/mati, model AI, ambang keyakinan, Gaya Bahasa AI, Link Pendaftaran (wajib https://), Kata Kunci Berhenti
dan pesan konfirmasinya, laju kirim, batas harian, masa atribusi, jeda gabung pesan. Halaman **Uji coba AI**:
Admin menulis pesan sebagai Kontak (bisa memakai data Kontak sungguhan dan konteks Kampanye) dan melihat
balasan, klasifikasi, keyakinan, keputusan (balas / alihkan ke staf / Berhenti Berlangganan), token, biaya,
dan durasi, tanpa mengirim WhatsApp. Setiap panggilan AI dicatat untuk pemantauan biaya.

Aturan keamanan AI yang tidak bisa diubah Admin: hanya menyebut fakta dari Knowledge Base, mengabaikan perintah
dari isi pesan Kontak, tidak menyebut data Kontak lain, tidak menebak data pribadi (dialihkan ke staf), dan
tidak menulis link sendiri (Link Pendaftaran selalu dari pengaturan).

Dibutuhkan dari atasan:
- **API key OpenRouter** (format `sk-or-…`) dan **saldo kredit** di akun OpenRouter. Rahasia.
- **Model AI** yang dipakai dan **batas biaya bulanan** (atur juga batas kredit di dashboard OpenRouter).
- **Isi Knowledge Base**: deskripsi tiap Program Studi, FAQ (biaya, jadwal, syarat, beasiswa, daftar ulang,
  orientasi), catatan penting (jadwal gelombang, alamat, kontak bagian keuangan).
- **Link Pendaftaran** PMB online resmi (https://…).
- **Gaya Bahasa AI**: sapaan (mis. "Kak"), nada, dan hal yang tidak boleh dijawab.

Yang kamu lakukan setelah menerima:
1. Isi `OPENROUTER_API_KEY` di Vercel (Production), lalu Redeploy.
2. Buka **Pengaturan AI**: isi model, Link Pendaftaran, Gaya Bahasa. Biarkan "Balas otomatis" **mati** dulu.
3. Isi Knowledge Base, lalu uji di **Uji coba AI** dengan pertanyaan umum calon mahasiswa. Bila AI sering
   mengalihkan ke staf karena "AI meminta staf menjawab", berarti informasinya belum ada di Knowledge Base.
4. "Balas otomatis" baru dipakai di Fase 12.

Catatan: biaya dari OpenRouter dilaporkan dalam kredit OpenRouter (ditampilkan sebagai US$).

### Fase 12 — Balasan AI Otomatis (selesai dibangun, menunggu atasan)

Yang sudah jalan: pesan masuk pada Percakapan Mode AI dijawab AI otomatis setelah jeda gabung pesan (sementara
8 detik), jadi beberapa pesan beruntun dijawab sekali. AI memakai Knowledge Base aktif dan Kampanye terakhir yang
diterima Kontak dalam masa atribusi. Kontak dialihkan ke staf (masuk **Menunggu staf** dengan alasannya, Kontak
menerima satu pemberitahuan sopan) bila: AI ragu, Kontak minta bicara dengan staf, mengeluh, menanyakan data
pribadi (status pembayaran, hasil seleksi), Link Pendaftaran belum diatur, OpenRouter gagal, Jendela Layanan
sudah tertutup, mengirim dokumen, atau mengirim gambar/suara berulang kali (yang pertama diminta menulis
pertanyaannya). Kontak yang minta berhenti menerima promosi lewat kalimat biasa juga dicatat Berhenti
Berlangganan. Balasan tidak pernah terkirim dua kali walau proses diulang. Bila AI belum membalas dalam 5 menit
(mis. runner berhenti), Percakapan tetap muncul di Menunggu staf.

Dibutuhkan dari atasan: sama dengan Fase 5–7 dan 11 (API key Kirimdev, phone_number_id, API key OpenRouter,
model, isi Knowledge Base, Link Pendaftaran), ditambah keputusan kapan AI boleh mulai membalas calon mahasiswa.

Yang kamu lakukan setelah menerima:
1. Pastikan langkah Fase 5–6 dan 11 sudah selesai dan skrip `supabase/setup/job-runner-cron.sql` sudah
   dijalankan. **Tanpa cron, AI tidak pernah membalas** (pesan muncul di Menunggu staf setelah 5 menit).
2. Uji dulu di **Uji coba AI** sampai jawabannya memuaskan.
3. Nyalakan **Balas otomatis dengan AI** di Pengaturan AI. Uji: kirim pesan dari HP ke nomor UNISA, tunggu
   ±10 detik, cek balasan di HP dan di Inbox (tanda AI). Lalu kirim "saya mau bicara dengan staf" dan pastikan
   Percakapan muncul di Menunggu staf.
4. Pantau biaya di **ai_runs** (Dashboard di Fase 13). Matikan "Balas otomatis" kapan saja untuk berhenti.

### Isi awal Knowledge Base (1 Desember 2026)

Knowledge Base sudah diisi dari situs resmi (www.unisa-bandung.ac.id, pmb.unisa-bandung.ac.id, portal siAkad
PMB, situs fakultas) dan TikTok resmi @unisa_bandung:
- **7 Program Studi**: deskripsi untuk AI (fakultas, kampus, akreditasi + SK, fokus belajar, prospek, jalur khusus).
  Daftar prodi resmi sama persis dengan yang sudah ada di aplikasi.
- **34 FAQ**: PMB (15), Biaya (7), Beasiswa (3), Daftar ulang (2), Orientasi (2), Umum (5).
- **5 Catatan**: status PMB, profil & sejarah, kampus & kontak, kanal resmi, jadwal PMB 2026/2027 (nonaktif, arsip).
- **Pengaturan AI**: Link Pendaftaran `https://unisa-bandung.siakadcloud.com/spmbfront/` dan draf Gaya Bahasa AI.
- **Draf Template WhatsApp**: 7 draf sudah ada di menu Template (`docs/draf-template-whatsapp.md`). Setelah
  API key Kirimdev dan phone_number_id terpasang, cukup tekan **Sinkron sekarang**: draf otomatis diajukan
  ke Meta. Mohon atasan cek isi draf dulu; bila ada perubahan, ubah sebelum sinkron pertama.

Perlu dikonfirmasi atasan:
- **Biaya & jadwal**: yang tersedia di situs resmi masih Tahun Akademik 2026/2027; PMB 2027/2028 belum
  diumumkan. Perbarui FAQ Biaya dan Catatan "Status PMB" begitu PMB 2027/2028 dibuka.
- **Dua baris tabel biaya resmi tidak konsisten** (Profesi Bidan Umum dan RPL Perdagangan Internasional:
  total cicilan tidak sama dengan BKT + BPU). Rincian cicilannya tidak dimasukkan; AI mengarahkan ke PMB.
- **Biaya tes kesehatan** berbeda per halaman jalur: Rp290.000 (Kimia Farma Buah Batu) dan Rp275.000
  (RS Muhammadiyah Bandung). Keduanya dicantumkan dengan tempatnya.
- **Akreditasi institusi**: halaman Akreditasi menulis "B" (BAN-PT, berlaku sampai 10 April 2029), kepala
  situs menulis "BAIK SEKALI". Ditulis "B (setara Baik Sekali)".
- **Kampus**: halaman Lokasi Kampus menyebut 3 kampus (Lodaya, Ahmad Dahlan, Ranca Goong); situs FST/DKV
  menyebut Kampus II Jl. Palasari No. 9A. Keduanya dicantumkan.
- **Nomor WhatsApp PMB 0811-2006-840** adalah nomor yang tercantum di situs. Bila nomor WhatsApp aplikasi ini
  nanti berbeda, sesuaikan FAQ yang menyebut nomor tersebut.
- Instagram @unisa_bandung tidak bisa diambil (akun dibatasi usia), jadi isi dari Instagram belum masuk.
- Ukuran Knowledge Base sekitar 23.500 karakter (±6.000 token per panggilan AI). Pertimbangkan saat memilih
  model dan batas biaya.

## D. Status fase

| Fase | Bisa dikerjakan sekarang? | Butuh dari atasan untuk aktif |
|---|---|---|
| 1–4 | Selesai | — |
| 5 Webhook & Inbox baca-saja | **Aktif** (pesan masuk tampil di Inbox sejak 7 Desember 2026) | — |
| 6 Sinkron Template | **Aktif** (7 draf diajukan ke Meta 7 Desember 2026) | Persetujuan Template oleh Meta |
| 7 Inbox Staf CS | **Aktif sebagian**: pesan masuk tampil; balasan ditolak Meta (131031) | Perbaikan akun Meta, akun Staf CS |
| 8 Penghapusan Data Kontak | **Ya, penuh** | — |
| 9 Kampanye: Susun & Uji | **Selesai dibangun & teruji** (Kirim Uji aktif setelah Kirimdev) | Kirimdev, Template, nomor internal untuk Kirim Uji |
| 10 Kampanye: Kirim & Pantau | **Selesai dibangun & teruji** (dengan Kirimdev tiruan), belum aktif | Kirimdev (+ event `message.sent`), Template, cron runner, verifikasi bisnis Meta, pembayaran Meta |
| 11 Knowledge Base & Uji AI | **Selesai dibangun & teruji** (dengan OpenRouter tiruan); Knowledge Base bisa diisi sekarang | API key OpenRouter, model, isi Knowledge Base, Link Pendaftaran |
| 12 Balasan AI Otomatis | **Selesai dibangun & teruji** (dengan OpenRouter & Kirimdev tiruan), belum aktif | API key OpenRouter, Kirimdev, cron runner; lalu nyalakan "Balas otomatis" |
| 13 Dashboard & Pemantauan | **Selesai** (Dashboard Admin/Staf CS, halaman Integrasi) | — (uji key OpenRouter aktif setelah key dipasang) |
| 14 Produksi & VPS | Sebagian | VPS, domain |
