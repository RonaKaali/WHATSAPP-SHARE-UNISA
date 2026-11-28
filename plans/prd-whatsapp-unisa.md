# PRD: UNISA WhatsApp Hub — Promosi Kampus & Informasi Mahasiswa Baru via WhatsApp

> Sumber: rekaman meeting "Perekaman standar 2" (28 November 2026) + wawancara lanjutan dengan pemilik project.
> Nama aplikasi masih nama kerja (lihat Further Notes).

## Problem Statement

Universitas 'Aisyiyah Bandung (UNISA) perlu menjangkau dua kelompok lewat WhatsApp: **calon mahasiswa**, untuk mempromosikan kampus dan Penerimaan Mahasiswa Baru (PMB), dan **mahasiswa baru**, untuk mengirim informasi penting seperti daftar ulang, orientasi, dan jadwal akademik. Saat ini tidak ada sistem yang bisa mengirim pesan massal secara resmi, aman dari pemblokiran nomor, dan sekaligus menjawab setiap balasan dengan cepat. Menjawab pertanyaan satu per satu secara manual memakan waktu staf, dan balasan yang lambat atau tidak nyambung ("ini siapa?") membuat calon mahasiswa kehilangan minat. Platform WhatsApp Web tidak resmi memang murah, tetapi dinilai kurang aman dan tidak stabil untuk dipakai institusi.

## Solution

Aplikasi web **UNISA WhatsApp Hub** yang terhubung ke WhatsApp Business resmi melalui Business Service Provider **Kirimdev** (Kirim.dev). Admin mengelola kontak calon mahasiswa dan mahasiswa baru, membuat kampanye dari template yang sudah disetujui Meta, menargetkannya per jenis kontak, program studi, angkatan, atau label, lalu menjadwalkan pengirimannya. Aplikasi mengirim template ke setiap kontak lewat API Kirimdev dengan laju aman, lalu memantau status pengiriman lewat webhook.

Ketika penerima membalas, webhook memicu **AI (via OpenRouter)** yang membalas secara otomatis dan kontekstual. AI tahu kampanye apa yang sedang dibalas, membaca riwayat percakapan, dan hanya menjawab dari knowledge base yang diisi Admin (program studi, FAQ kampus, informasi PMB dan mahasiswa baru). Bila calon mahasiswa berminat mendaftar, AI mengirimkan link pendaftaran online resmi. Bila AI ragu, penerima minta bicara dengan manusia, atau ada keluhan, percakapan dialihkan ke Staf CS di inbox aplikasi.

**Tech Stack:**
- Frontend: Next.js (App Router), Tailwind CSS, shadcn/ui
- Backend: Supabase (Postgres, Auth email & password, Row Level Security, Realtime)
- Worker latar belakang: proses Node terpisah untuk pengiriman kampanye dan pemrosesan AI
- Package manager: pnpm
- Deployment: VPS (Docker Compose + Nginx + HTTPS Let's Encrypt)
- Integrasi: Kirimdev WhatsApp Cloud API (REST + webhook), OpenRouter Chat Completions API
- Warna (palet UNISA Bandung): Primary `#008F5A` · Primary Dark `#005F3D` · Deep Forest `#173B2E` · Accent Lime `#D7E83F` · Accent Gold `#D6B342` · Surface `#F3FBF7` / `#EAF7F0` · Border `#D3E9DD` / `#E8ECEF` · Teks `#27343D` / `#6E7A82`

## User Stories

### Autentikasi & Pengguna

1. Sebagai Admin, saya ingin login dengan email dan password agar akses aplikasi aman.
2. Sebagai Staf CS, saya ingin login dengan email dan password agar bisa menangani chat yang dialihkan ke saya.
3. Sebagai Admin, saya ingin mengundang pengguna baru dengan email dan menentukan perannya (Admin atau Staf CS) agar onboarding tim terpusat.
4. Sebagai Admin, saya ingin menonaktifkan akun pengguna agar orang yang sudah tidak bertugas tidak bisa mengakses data kontak.
5. Sebagai pengguna, saya ingin mereset password lewat email agar bisa masuk lagi bila lupa.
6. Sebagai Staf CS, saya ingin hanya melihat menu inbox dan kontak (tanpa pengaturan, kampanye, atau manajemen pengguna) agar tampilan fokus pada tugas saya.
7. Sebagai sistem, saya ingin menolak setiap akses ke halaman dan data tanpa sesi yang valid agar data kontak tidak bocor.

### Kontak

8. Sebagai Admin, saya ingin mengimpor kontak dari file CSV/Excel (nama, nomor WhatsApp, jenis kontak, program studi, tahun angkatan, label, tanggal & sumber persetujuan) agar daftar penerima cepat terisi.
9. Sebagai Admin, saya ingin melihat pratinjau impor beserta baris yang ditolak (nomor tidak valid, duplikat, jenis kontak tidak dikenal, program studi tidak dikenal) sebelum menyimpan agar data yang masuk bersih.
10. Sebagai Admin, saya ingin nomor otomatis dinormalisasi ke format internasional (misal `0812…` menjadi `+62812…`) agar tidak ada kontak ganda karena beda format.
11. Sebagai Admin, saya ingin menambah dan mengedit kontak satu per satu agar bisa memperbaiki data tanpa impor ulang.
12. Sebagai sistem, saya ingin otomatis membuat kontak baru (jenis "belum diketahui") ketika nomor yang belum dikenal mengirim chat agar setiap percakapan punya kontak.
13. Sebagai Admin, saya ingin setiap kontak punya jenis (Calon Mahasiswa atau Mahasiswa Baru), program studi (minat untuk calon mahasiswa, prodi diterima untuk mahasiswa baru), dan tahun angkatan agar informasi bisa ditargetkan dengan tepat.
14. Sebagai Admin, saya ingin memberi label tambahan pada kontak (misal "Peserta Expo Kampus", "Jalur Prestasi") agar bisa menargetkan kelompok di luar kolom tetap.
15. Sebagai Admin, saya ingin mencari dan memfilter kontak berdasarkan nama, nomor, jenis, program studi, angkatan, label, dan status persetujuan agar mudah menemukan kontak tertentu.
16. Sebagai sistem, saya ingin menandai kontak "berhenti berlangganan" ketika kontak membalas kata kunci berhenti (misal STOP atau BERHENTI) agar kontak itu tidak lagi menerima kampanye promosi.
17. Sebagai Admin, saya ingin melihat status persetujuan setiap kontak (setuju, berhenti berlangganan, belum ada data) agar kampanye promosi hanya dikirim ke yang sudah setuju.
18. Sebagai Staf CS, saya ingin melihat profil kontak beserta riwayat percakapan dan kampanye yang pernah diterima agar punya konteks sebelum membalas.

### Program Studi (Data Referensi)

19. Sebagai Admin, saya ingin mengelola daftar program studi (nama, jenjang, fakultas, aktif/nonaktif) agar kolom program studi kontak, filter kampanye, dan jawaban AI memakai daftar yang sama.

### Template

20. Sebagai Admin, saya ingin aplikasi menarik daftar template WhatsApp yang sudah disetujui dari Kirimdev agar kampanye hanya memakai template yang sah.
21. Sebagai Admin, saya ingin melihat isi, bahasa, kategori (Marketing/Utility), dan jumlah variabel setiap template agar tahu data apa yang perlu diisi.
22. Sebagai Admin, saya ingin menyinkronkan ulang template secara manual setelah membuat template baru di dashboard Kirimdev agar template baru langsung bisa dipakai.
23. Sebagai sistem, saya ingin menyembunyikan template yang tidak lagi berstatus disetujui dari pilihan kampanye baru agar pengiriman tidak gagal.

### Kampanye

24. Sebagai Admin, saya ingin membuat kampanye dengan nama, jenis (Promosi Kampus atau Informasi), template, dan target penerima agar pesan sampai ke orang yang tepat.
25. Sebagai Admin, saya ingin menargetkan penerima berdasarkan jenis kontak, program studi, tahun angkatan, label, atau kontak terpilih (dan kombinasinya) agar, misalnya, info daftar ulang hanya terkirim ke mahasiswa baru Prodi Keperawatan angkatan 2027.
26. Sebagai Admin, saya ingin memetakan variabel template ke data kontak (misal `{{1}}` = nama, `{{2}}` = program studi) atau ke teks tetap agar pesan terasa personal.
27. Sebagai Admin, saya ingin menulis "brief kampanye" (isi promosi atau informasi, tanggal penting, tujuan) agar AI tahu konteks ketika penerima membalas.
28. Sebagai Admin, saya ingin melihat pratinjau pesan dengan data kontak contoh dan jumlah penerima final sebelum mengirim agar tidak salah kirim.
29. Sebagai sistem, saya ingin otomatis mengecualikan kontak yang berhenti berlangganan dan kontak tanpa persetujuan dari kampanye Promosi Kampus agar kualitas nomor bisnis terjaga.
30. Sebagai Admin, saya ingin mengirim kampanye uji ke beberapa nomor internal dulu agar bisa memeriksa tampilannya di WhatsApp.
31. Sebagai Admin, saya ingin mengirim kampanye sekarang atau menjadwalkannya pada tanggal dan jam tertentu (WIB) agar pesan sampai di waktu yang tepat.
32. Sebagai sistem, saya ingin mengirim pesan dengan laju yang dibatasi (sesuai batas paket Kirimdev dan batas harian Meta) agar tidak terkena rate limit atau pembatasan nomor.
33. Sebagai Admin, saya ingin menjeda, melanjutkan, dan membatalkan kampanye yang sedang berjalan agar bisa menghentikan kesalahan secepatnya.
34. Sebagai Admin, saya ingin melihat progres kampanye secara langsung (antre, terkirim, diterima, dibaca, gagal, dibalas) agar tahu performanya.
35. Sebagai Admin, saya ingin melihat daftar penerima yang gagal beserta alasannya (nomor tidak terdaftar di WhatsApp, berhenti berlangganan, kuota harian habis) agar bisa memperbaiki penyebabnya.
36. Sebagai Admin, saya ingin mengirim ulang hanya ke penerima yang gagal karena alasan sementara (misal kuota harian) setelah penyebabnya teratasi agar tidak mengirim dobel ke yang sudah menerima.
37. Sebagai sistem, saya ingin setiap pengiriman ke satu penerima dalam satu kampanye hanya terjadi sekali walaupun worker restart atau API Kirimdev di-retry agar tidak ada pesan ganda.

### Webhook & Pesan Masuk

38. Sebagai sistem, saya ingin menerima event webhook Kirimdev hanya bila tanda tangan HMAC-nya valid dan timestamp-nya masih baru agar tidak ada event palsu.
39. Sebagai sistem, saya ingin mengabaikan event yang sudah pernah diproses (berdasarkan ID event) agar retry dari Kirimdev tidak menghasilkan balasan ganda.
40. Sebagai sistem, saya ingin membalas webhook dengan kode 2xx secepatnya lalu memproses event di latar belakang agar tidak melewati batas waktu 10 detik Kirimdev.
41. Sebagai sistem, saya ingin memperbarui status setiap pesan keluar (terkirim, diterima, dibaca, gagal) dari event status agar statistik kampanye akurat.
42. Sebagai sistem, saya ingin menyimpan setiap pesan masuk (teks, dan penanda untuk gambar, dokumen, audio, lokasi) ke percakapan kontak yang benar agar riwayat lengkap.
43. Sebagai sistem, saya ingin mengaitkan balasan dengan kampanye terakhir yang diterima kontak tersebut dalam 7 hari terakhir agar AI dan laporan tahu balasan itu untuk kampanye apa.
44. Sebagai sistem, saya ingin mencatat kapan pesan masuk terakhir dari setiap kontak agar tahu apakah jendela layanan 24 jam masih terbuka.

### Balasan AI Otomatis

45. Sebagai calon mahasiswa, saya ingin pertanyaan saya tentang kampus (program studi, biaya, jadwal PMB, beasiswa) dijawab dalam hitungan detik dengan jawaban yang nyambung dengan promosi yang saya terima agar saya tidak merasa bicara dengan orang asing.
46. Sebagai mahasiswa baru, saya ingin pertanyaan saya tentang informasi yang dikirim (daftar ulang, orientasi, jadwal) dijawab cepat dan sesuai konteks pesan yang saya terima agar saya tidak bingung.
47. Sebagai sistem, saya ingin AI menyusun balasan dari: instruksi gaya bahasa, knowledge base, brief kampanye terkait, data kontak (jenis, program studi, angkatan), dan riwayat percakapan terakhir agar jawabannya kontekstual dan benar.
48. Sebagai sistem, saya ingin AI hanya menyebut informasi (biaya, jadwal, syarat, program studi) yang ada di knowledge base agar AI tidak mengarang.
49. Sebagai sistem, saya ingin AI mengklasifikasikan setiap pesan masuk (pertanyaan, minat mendaftar, minta manusia, keluhan, berhenti berlangganan, lainnya) agar tindakan lanjutannya tepat.
50. Sebagai calon mahasiswa, saya ingin langsung mendapat link pendaftaran online resmi ketika saya menyatakan ingin mendaftar agar bisa segera mendaftar.
51. Sebagai sistem, saya ingin mengalihkan percakapan ke Staf CS ketika AI tidak yakin, informasi tidak ada di knowledge base, penerima minta bicara dengan manusia, atau penerima mengeluh agar penerima tetap terlayani.
52. Sebagai penerima, saya ingin diberi tahu dengan sopan bahwa staf akan segera membalas ketika percakapan dialihkan agar saya tidak menunggu tanpa kabar.
53. Sebagai sistem, saya ingin AI berhenti membalas otomatis selama percakapan ditangani Staf CS agar tidak terjadi balasan bertabrakan.
54. Sebagai sistem, saya ingin AI hanya mengirim balasan bebas (free-form) saat jendela 24 jam terbuka agar tidak terkena error Meta.
55. Sebagai sistem, saya ingin menggabungkan beberapa pesan beruntun dari penerima dalam jeda singkat menjadi satu giliran AI agar AI tidak membalas setiap potongan kalimat.
56. Sebagai sistem, saya ingin mengalihkan percakapan ke Staf CS bila panggilan OpenRouter gagal atau lambat setelah retry agar penerima tidak terabaikan.
57. Sebagai sistem, saya ingin mencatat setiap panggilan AI (model, token, biaya, durasi, hasil klasifikasi) agar biaya AI bisa dipantau.
58. Sebagai sistem, saya ingin menanggapi pesan non-teks (gambar, audio, dokumen) dengan meminta penerima menulis pertanyaannya, atau mengalihkannya ke Staf CS, agar pesan itu tidak diabaikan.

### Inbox Staf CS

59. Sebagai Staf CS, saya ingin melihat daftar percakapan yang dialihkan ke staf, diurutkan dari yang paling lama menunggu, agar tidak ada yang terlewat.
60. Sebagai Staf CS, saya ingin melihat alasan pengalihan (AI ragu, minta manusia, keluhan, error AI, pesan non-teks) agar tahu harus berbuat apa.
61. Sebagai Staf CS, saya ingin mengambil (assign ke diri sendiri) percakapan agar tidak dua staf membalas orang yang sama.
62. Sebagai Staf CS, saya ingin membalas dengan teks bebas saat jendela 24 jam terbuka agar bisa melanjutkan percakapan.
63. Sebagai Staf CS, saya ingin aplikasi memberi tahu bahwa jendela 24 jam sudah tertutup dan menawarkan pengiriman template agar saya tetap bisa menghubungi penerima.
64. Sebagai Staf CS, saya ingin pesan baru muncul di inbox secara langsung tanpa memuat ulang halaman agar respons cepat.
65. Sebagai Staf CS, saya ingin menyelesaikan percakapan atau mengembalikannya ke mode AI agar AI melanjutkan percakapan berikutnya.
66. Sebagai Admin, saya ingin melihat semua percakapan (termasuk yang sedang ditangani AI) agar bisa mengawasi kualitas balasan AI.

### Knowledge Base & Pengaturan AI

67. Sebagai Admin, saya ingin mengelola informasi kampus untuk AI: deskripsi program studi, FAQ (PMB, biaya, beasiswa, daftar ulang, orientasi), dan catatan informasi penting, agar AI menjawab dengan benar.
68. Sebagai Admin, saya ingin mengatur link pendaftaran online resmi agar AI selalu mengirim link yang benar ketika ada minat mendaftar.
69. Sebagai Admin, saya ingin menulis instruksi gaya bahasa AI (sapaan, nada, hal yang tidak boleh dijawab) agar balasan sesuai citra UNISA.
70. Sebagai Admin, saya ingin memilih model AI OpenRouter dan menyalakan/mematikan balasan otomatis secara global agar bisa mengontrol biaya dan perilaku AI.
71. Sebagai Admin, saya ingin menguji AI di halaman uji coba (mengetik pesan contoh sebagai kontak tertentu atau kampanye tertentu dan melihat balasan beserta klasifikasinya) tanpa mengirim WhatsApp sungguhan agar bisa menyetel knowledge base dengan aman.

### Dashboard & Pemantauan

72. Sebagai Admin, saya ingin melihat ringkasan: kampanye aktif, pesan terkirim/gagal, tingkat balasan per kampanye, jumlah minat mendaftar yang terdeteksi AI, percakapan menunggu staf, dan biaya AI bulan ini agar bisa menilai kinerja.
73. Sebagai Admin, saya ingin melihat status koneksi Kirimdev (API key valid, webhook terakhir diterima) agar tahu bila integrasi bermasalah.
74. Sebagai sistem, saya ingin menyimpan log event webhook dan error integrasi agar masalah bisa ditelusuri.

## Implementation Decisions

### Arsitektur Umum

- **Next.js** melayani UI dan route API (termasuk endpoint penerima webhook). **Worker Node terpisah** (container sendiri di Docker Compose) menjalankan pekerjaan latar belakang: pengiriman kampanye, pemrosesan event webhook, dan pemanggilan AI.
- **Antrian pekerjaan berbasis Postgres** (tabel `jobs`, diambil dengan `FOR UPDATE SKIP LOCKED`, dengan jadwal `run_at`, jumlah percobaan, dan backoff). Tidak memakai Redis agar stack tetap Supabase + Node saja.
- **Supabase Realtime** dipakai untuk memperbarui inbox dan progres kampanye di browser tanpa memuat ulang halaman.
- Semua akses ke Kirimdev dan OpenRouter dilakukan **hanya di server/worker**; API key tidak pernah dikirim ke browser.
- Integrasi pihak ketiga dibungkus modul adaptor tersendiri (`kirimdev client`, `openrouter client`) agar logika bisnis bisa diuji tanpa jaringan (adaptor di-mock di test).

### Model Data (Supabase)

- `profiles` — terhubung ke `auth.users`; nama, role (`admin` | `cs`), is_active.
- `whatsapp_accounts` — phone_number_id Kirimdev, nomor tampilan, nama. Satu baris untuk saat ini; disiapkan agar multi-nomor bisa ditambah tanpa migrasi besar.
- `study_programs` — nama, jenjang (misal D3, S1, Profesi), fakultas, deskripsi untuk AI, is_active.
- `contacts` — phone_e164 (unik), nama, jenis (`calon_mahasiswa` | `mahasiswa_baru` | `unknown`), study_program_id (minat atau diterima, opsional), tahun_angkatan (opsional), sumber (`import` | `manual` | `inbound`), consent_status (`opted_in` | `opted_out` | `unknown`), consent_at, consent_source, last_inbound_at, created_at.
- `labels` + `contact_labels` (many-to-many).
- `templates` — salinan template dari Kirimdev: nama, bahasa, kategori, status, isi komponen, jumlah variabel, synced_at.
- `campaigns` — nama, jenis (`promosi` | `informasi`), template_id, pemetaan variabel (JSON), brief untuk AI, filter audiens (JSON: jenis, program studi, angkatan, label, kontak terpilih), scheduled_at, status (`draft` | `scheduled` | `running` | `paused` | `completed` | `cancelled`), created_by.
- `campaign_recipients` — campaign_id, contact_id (unik per pasangan), parameter yang sudah di-resolve, idempotency_key, wamid, status (`pending` | `queued` | `sent` | `delivered` | `read` | `failed` | `skipped`), error_code, error_message, timestamps per status, replied_at.
- `conversations` — satu per kontak per nomor WA; mode (`ai` | `human`), status (`open` | `resolved`), handover_reason, assigned_to, attributed_campaign_id, last_message_at.
- `messages` — conversation_id, arah (`inbound` | `outbound`), pengirim (`contact` | `ai` | `staff` | `campaign`), tipe, isi teks, wamid (unik bila ada), status, raw payload, created_at.
- `faqs` — kategori (PMB, biaya, beasiswa, daftar ulang, orientasi, umum), pertanyaan, jawaban, is_active.
- `knowledge_notes` — judul, isi, is_active (informasi penting lain yang boleh dipakai AI).
- `ai_settings` — satu baris: instruksi gaya, model, auto_reply_enabled, ambang confidence, link pendaftaran online, kata kunci berhenti.
- `ai_runs` — conversation_id, model, prompt_tokens, completion_tokens, biaya, latency, intent, confidence, hasil (`replied` | `handover` | `error`), error.
- `webhook_events` — event_id (unik, dipakai untuk dedup), tipe, sumber, payload mentah, status proses, error, received_at.
- `jobs` — tipe, payload, status, run_at, attempts, last_error.
- **Row Level Security** aktif di semua tabel: Admin akses penuh; Staf CS hanya baca/tulis kontak, percakapan, dan pesan, serta baca program studi; tabel pengaturan, kampanye, knowledge base, dan pengguna hanya untuk Admin.

### Integrasi Kirimdev (WhatsApp Cloud API)

- Base URL `https://api.kirimdev.com/v1`, autentikasi `Authorization: Bearer <API key>` (format `kdv_live_…`), disimpan sebagai environment variable.
- **Kirim pesan** (template dan teks bebas): `POST /v1/{phone_number_id}/messages`. Template dikirim dengan `type: "template"`, nama template, kode bahasa, dan parameter body posisi (`{{1}}`, `{{2}}`, …).
- **Idempotensi**: setiap pengiriman membawa header `Idempotency-Key` berupa UUIDv4 yang disimpan di `campaign_recipients` (atau di pesan keluar) sebelum request dikirim; retry memakai kunci yang sama. Kunci berlaku 24 jam di Kirimdev.
- **Template**: daftar diambil dari `GET /v1/{phone_number_id}/templates`; hanya status `approved` yang bisa dipilih. Template dibuat dan diajukan di dashboard Kirimdev, bukan di aplikasi. Kampanye Promosi Kampus memakai template kategori Marketing; kampanye Informasi umumnya Utility (keputusan kategori akhir ada di Meta saat review).
- **Kampanye dijalankan oleh aplikasi sendiri** (bukan fitur Broadcast dashboard Kirimdev, karena API Kirimdev tidak menyediakan endpoint untuk mengirim broadcast). Worker mengirim template per penerima.
- **Pembatasan laju**: laju kirim per menit bisa diatur di pengaturan dan default-nya mengikuti batas tulis paket Kirimdev (Starter 60/menit, Pro 600/menit, Business 1.200/menit, per organisasi). Respons 429 dihormati dengan menunggu `Retry-After` × jitter 1,0–1,25. Batas harian Meta (mulai 250 penerima unik per 24 jam untuk nomor baru) ditampilkan sebagai peringatan saat jumlah penerima kampanye melebihi batas yang diatur Admin.
- **Error yang ditangani khusus**: `outside_24h_window` (balasan bebas saat jendela tertutup → jangan retry payload yang sama), `template_not_found`, `template_param_mismatch`, `template_param_format_mismatch`, `marketing_opted_out` (tandai kontak berhenti berlangganan), `quota_exceeded` (batas harian Meta habis → gagal sementara, bisa dikirim ulang setelah jendela 24 jam reset), `130429` (melebihi throughput per detik → kirim ulang otomatis dengan backoff).
- **Webhook**: satu langganan via `POST /v1/webhook_subscriptions` untuk event `message.received` dan `message.status` (dibuat sekali saat setup; `initial_secret` hanya muncul sekali dan disimpan sebagai environment variable).
  - Verifikasi `X-Kirim-Signature: t=<detik>,v1=<hex>[,v1=…]`: HMAC-SHA256 atas string `"{t}.{raw_body}"` dengan setiap secret aktif, encoding hex, perbandingan constant-time, toleransi timestamp 300 detik. Lolos bila salah satu `v1` cocok (mendukung rotasi secret).
  - Body dibaca mentah sebelum di-parse; request dengan tanda tangan salah ditolak 401 dan tidak disimpan.
  - Dedup berdasarkan header `X-Kirim-Event-Id` lewat constraint unik di `webhook_events`.
  - Endpoint menyimpan event lalu langsung membalas 200; pemrosesan dilakukan worker. Kirimdev menganggap 3xx sebagai gagal dan memberi batas 10 detik.
  - Urutan event tidak dijamin: status pesan diperlakukan sebagai state machine per `wamid` (status tidak boleh turun, misal `read` tidak ditimpa `delivered`); pesan diurutkan berdasarkan `timestamp`.
  - Payload `message.received` memakai format Meta passthrough: `entry[0].changes[0].value` dengan `metadata.phone_number_id`, `messages[0].from`, `messages[0].id`, `messages[0].type`, dan `messages[0].text.body`.

### Jendela 24 Jam & Persetujuan

- Jendela dianggap terbuka bila `last_inbound_at` kontak ≤ 24 jam lalu. Mengirim template **tidak** membuka jendela.
- AI dan Staf CS hanya boleh mengirim teks bebas saat jendela terbuka; saat tertutup, UI staf menawarkan pengiriman template.
- Kampanye **Promosi Kampus** hanya ke kontak `opted_in`; kampanye **Informasi** ke kontak selain `opted_out`. Kontak `opted_out` tidak pernah menerima kampanye promosi.
- Kata kunci berhenti (default `STOP`, `BERHENTI`, dapat diubah Admin) mengubah status kontak menjadi `opted_out`, mengirim satu konfirmasi, dan menghentikan AI untuk pesan itu.

### AI (OpenRouter)

- Endpoint `POST https://openrouter.ai/api/v1/chat/completions` (format kompatibel OpenAI), API key di environment variable, model dipilih Admin di pengaturan.
- **Konteks prompt**: instruksi sistem tetap (aturan keamanan & format) + instruksi gaya bahasa dari Admin + knowledge base (program studi aktif, FAQ aktif, catatan informasi) + link pendaftaran online + brief dan isi template kampanye yang dikaitkan + data kontak (jenis, program studi, angkatan) + riwayat percakapan terakhir (jumlah pesan dibatasi).
- **Output terstruktur (JSON)** yang divalidasi skema: `reply`, `intent` (`question` | `registration_interest` | `human_request` | `complaint` | `opt_out` | `other`), `confidence` (0–1), `needs_handover`, `handover_reason`. Output yang tidak valid diperlakukan sebagai error.
- **Minat mendaftar**: bila intent `registration_interest`, balasan wajib memuat link pendaftaran online dari `ai_settings`. Link disisipkan oleh sistem, bukan ditulis AI, agar tidak pernah salah. Bila link belum diatur Admin, percakapan dialihkan ke Staf CS. Tidak ada pencatatan data pendaftar di aplikasi.
- **Aturan pengalihan ke staf**: confidence di bawah ambang (default 0,6, dapat diatur), `needs_handover` true, intent `human_request` atau `complaint`, output tidak valid, atau OpenRouter gagal setelah 2 kali retry/timeout 20 detik. Saat dialihkan, AI mengirim satu pesan pemberitahuan sopan (bila jendela terbuka) lalu mode percakapan menjadi `human`.
- **Debounce**: pesan masuk beruntun dari kontak yang sama digabung dalam jeda 8 detik sebelum AI dipanggil (satu job AI per percakapan pada satu waktu).
- AI tidak dipanggil bila `auto_reply_enabled` mati, mode percakapan `human`, atau kontak baru saja berhenti berlangganan.

### Atribusi Kampanye

- Balasan dikaitkan ke kampanye terakhir yang statusnya `sent`/`delivered`/`read` untuk kontak itu dalam 7 hari terakhir. `campaign_recipients.replied_at` diisi pada balasan pertama, dan dipakai untuk menghitung tingkat balasan.

### Autentikasi & Peran

- Supabase Auth email & password; undangan pengguna dan reset password lewat email Supabase.
- Dua peran: **Admin** (semua fitur) dan **Staf CS** (inbox dan kontak).
- Peran disimpan di `profiles` dan ditegakkan di dua lapis: proteksi route server dan RLS database. Pengguna nonaktif tidak bisa login.

### Zona Waktu & Format

- Semua timestamp disimpan dalam UTC; ditampilkan dan dijadwalkan dalam WIB (Asia/Jakarta).
- Nomor telepon disimpan dalam format E.164 (`+62…`); normalisasi: hapus karakter non-digit, `0` di depan diganti `62`, tambahkan `+`.

### Deployment

- Docker Compose: container web (Next.js), container worker, Nginx reverse proxy, HTTPS via Let's Encrypt. Webhook wajib HTTPS dengan sertifikat valid.
- Environment variables: Supabase URL & keys, Kirimdev API key, phone_number_id, webhook signing secret(s), OpenRouter API key, URL aplikasi.
- Endpoint health check `/api/health`; container `restart: always`.

## Out of Scope

- **Pencatatan data calon pendaftar & integrasi sistem PMB/SIAKAD** — calon mahasiswa diarahkan ke link pendaftaran online resmi; pendaftaran terjadi di sistem PMB kampus.
- **Penjualan, pesanan, dan pembayaran** — UNISA tidak berjualan lewat aplikasi ini.
- **Pesan ke orang tua/wali** — penerima hanya calon mahasiswa dan mahasiswa baru.
- **Scraping kontak dari Google Maps** — belum ada kesepakatan scope dan harga; dibuat PRD terpisah bila disetujui.
- **Program pelatihan staf UNISA** — bukan fitur aplikasi; layanan terpisah.
- **Integrasi WhatsApp Web tidak resmi** (Fonnte dan sejenisnya) — diputuskan tidak dipakai.
- **Pembuatan & pengajuan template dari aplikasi** — template dibuat di dashboard Kirimdev; aplikasi hanya menyinkronkan.
- **Lebih dari satu nomor WhatsApp** — model data sudah siap, tetapi UI dan logika hanya untuk satu nomor.
- **Sinkronisasi Google Sheets** — kontak masuk lewat impor CSV/Excel, input manual, atau chat masuk.
- **Pemahaman isi gambar, audio, atau dokumen oleh AI** — pesan non-teks hanya dicatat dan ditanggapi sesuai aturan di atas.
- **Aplikasi mobile native** — cukup web responsif.
- **Multi-bahasa antarmuka** — antarmuka dalam Bahasa Indonesia.

## Further Notes

- **Anggaran**: anggaran utama masih dalam proses pengajuan; meeting memutuskan pengembangan dimulai lebih dulu. Sumber dana tahap awal belum ditentukan.
- **Biaya WhatsApp**: biaya percakapan/template ditagih Meta langsung ke WhatsApp Business Account (perlu metode pembayaran di Meta Business Suite), terpisah dari biaya paket Kirimdev. Harga paket Kirimdev belum dikonfirmasi. Template Marketing (promosi) umumnya lebih mahal daripada Utility (informasi).
- **Onboarding Kirimdev & Meta**: syarat verifikasi bisnis dan approval nomor belum dirinci. Nomor baru mulai di batas 250 penerima unik per 24 jam; naik ke 2.000 butuh verifikasi bisnis. Ini membatasi ukuran kampanye awal, terutama untuk kampanye ke seluruh mahasiswa baru satu angkatan.
- **Perlu dicek sebelum fase kampanye**: dokumentasi Kirimdev untuk kirim template hanya menyebut respons `202` tanpa contoh body. Bentuk respons (apakah memuat `wamid`) harus dipastikan dari spesifikasi OpenAPI Kirimdev (`/v1/openapi.json`), karena `wamid` dipakai untuk mencocokkan event status.
- **Persetujuan kontak**: kontak hasil impor untuk kampanye promosi wajib punya bukti persetujuan (opt-in), sesuai kebijakan WhatsApp dan UU Pelindungan Data Pribadi. UNISA perlu memastikan data calon mahasiswa (misal dari expo atau formulir minat) memenuhi ini.
- **Domain & HTTPS**: dibutuhkan domain/subdomain dengan sertifikat valid untuk URL webhook.
- **Model AI**: model OpenRouter awal dan batas biaya bulanan belum ditentukan; aplikasi mencatat biaya per panggilan agar bisa dipantau.
- **Default yang bisa diubah Admin**: ambang confidence 0,6; debounce 8 detik; atribusi kampanye 7 hari; timeout AI 20 detik dengan 2 kali retry; kata kunci berhenti `STOP` / `BERHENTI`.
- **Nama aplikasi**: "UNISA WhatsApp Hub" masih nama kerja; warna mengikuti `palet-warna-unisa-bandung.md`.
- **Sumber teknis**: dokumentasi Kirimdev (overview, webhooks, signing, 24h window, broadcast recipe, rate limits, idempotency, send templates) dan referensi Chat Completions OpenRouter, dibaca 28 November 2026.
