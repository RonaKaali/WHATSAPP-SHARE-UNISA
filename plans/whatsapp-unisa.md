# Plan: UNISA WhatsApp Hub — Promosi Kampus & Informasi Mahasiswa Baru

> Source PRD: plans/prd-whatsapp-unisa.md

## Architectural Decisions

Keputusan durable yang berlaku di semua fase:

- **Routes (UI):** `/login` · `/reset-password` · `/dashboard` · `/inbox` · `/inbox/[conversationId]` · `/contacts` · `/contacts/[id]` · `/contacts/import` · `/campaigns` · `/campaigns/new` · `/campaigns/[id]` · `/templates` · `/knowledge` (program studi, FAQ, catatan) · `/settings/ai` · `/settings/ai/playground` · `/settings/integrations` · `/admin/users`
- **Routes (API):** `POST /api/webhooks/kirimdev` (penerima webhook) · `GET /api/health`
- **Akses per peran:** Admin → semua route. Staf CS → `/inbox*`, `/contacts` dan `/contacts/[id]` (tanpa impor), `/dashboard` versi ringkas. Route lain redirect ke `/inbox`.
- **Schema (Supabase Postgres):**
  - `profiles` — id (= auth.users.id), name, role (admin|cs), is_active, created_at
  - `whatsapp_accounts` — id, phone_number_id, display_number, name
  - `study_programs` — id, name, level, faculty, ai_description, is_active
  - `contacts` — id, phone_e164 (unique), name, contact_type (calon_mahasiswa|mahasiswa_baru|unknown), study_program_id?, cohort_year?, source (import|manual|inbound), consent_status (opted_in|opted_out|unknown), consent_at?, consent_source?, last_inbound_at?, created_at, updated_at
  - `labels` — id, name (unique) · `contact_labels` — contact_id, label_id
  - `templates` — id, whatsapp_account_id, name, language, category, status, components (jsonb), variable_count, synced_at · unique (whatsapp_account_id, name, language)
  - `campaigns` — id, name, kind (promosi|informasi), template_id, variable_mapping (jsonb), ai_brief, audience_filter (jsonb), scheduled_at?, status (draft|scheduled|running|paused|completed|cancelled), created_by, created_at
  - `campaign_recipients` — id, campaign_id, contact_id, resolved_params (jsonb), idempotency_key (uuid), wamid?, status (pending|queued|sent|delivered|read|failed|skipped), error_code?, error_message?, queued_at?, sent_at?, delivered_at?, read_at?, failed_at?, replied_at? · unique (campaign_id, contact_id)
  - `conversations` — id, contact_id, whatsapp_account_id, mode (ai|human), status (open|resolved), handover_reason?, assigned_to?, attributed_campaign_id?, last_message_at · unique (contact_id, whatsapp_account_id)
  - `messages` — id, conversation_id, direction (inbound|outbound), sender (contact|ai|staff|campaign), type, body?, wamid? (unique), status?, raw (jsonb), sent_by_user_id?, created_at, provider_timestamp?
  - `faqs` — id, category, question, answer, is_active
  - `knowledge_notes` — id, title, body, is_active
  - `ai_settings` — single row: style_instructions, model, auto_reply_enabled, confidence_threshold (default 0.6), registration_url?, stop_keywords (default {STOP,BERHENTI}), debounce_seconds (default 8), attribution_days (default 7), send_rate_per_minute (default 60), daily_recipient_warning (default 250)
  - `ai_runs` — id, conversation_id?, model, prompt_tokens, completion_tokens, cost, latency_ms, intent?, confidence?, outcome (replied|handover|error), error?, is_playground, created_at
  - `webhook_events` — id, event_id (unique), event_type, source (meta|kirim), payload (jsonb), status (received|processed|failed|ignored), error?, received_at, processed_at?
  - `jobs` — id, type, payload (jsonb), status (pending|running|done|failed), run_at, attempts, max_attempts, last_error?, dedupe_key? (unique while pending/running), created_at
- **Key models:** Contact, StudyProgram, Template, Campaign, CampaignRecipient, Conversation, Message, AiSettings, AiRun, WebhookEvent, Job
- **Auth:** Supabase Auth email & password; peran di `profiles.role`; ditegakkan di middleware/route server dan RLS. User nonaktif ditolak.
- **Third-party boundaries:** satu modul adaptor Kirimdev (kirim pesan, daftar template, verifikasi signature, parse webhook) dan satu modul adaptor OpenRouter (chat completion → output JSON tervalidasi). Logika bisnis hanya bergantung pada interface adaptor; test memakai fake adaptor, tidak memanggil jaringan.
- **Kirimdev:** base `https://api.kirimdev.com/v1`, Bearer key; kirim `POST /v1/{phone_number_id}/messages` dengan header `Idempotency-Key` (UUIDv4); template `GET /v1/{phone_number_id}/templates`; webhook HMAC-SHA256 atas `"{t}.{raw_body}"`, toleransi 300 detik, dedup `X-Kirim-Event-Id`, balas 2xx < 10 detik.
- **OpenRouter:** `POST https://openrouter.ai/api/v1/chat/completions`, model dari `ai_settings.model`.
- **Worker:** proses Node terpisah yang mengambil `jobs` dengan `FOR UPDATE SKIP LOCKED`. Tipe job: `process_webhook_event`, `send_campaign_batch`, `ai_reply`, `sync_templates`.
- **Format:** nomor E.164 `+62…`; timestamp UTC di DB, tampilan & jadwal WIB (Asia/Jakarta).
- **Tech stack:** Next.js (App Router) · Tailwind CSS · shadcn/ui · Supabase · pnpm · Vitest · VPS (Docker Compose + Nginx + Let's Encrypt)
- **Warna:** Primary `#008F5A` · Primary Dark `#005F3D` · Deep Forest `#173B2E` · Lime `#D7E83F` · Gold `#D6B342` · Surface `#F3FBF7` / `#EAF7F0` · Border `#D3E9DD` / `#E8ECEF` · Teks `#27343D` / `#6E7A82`

---

## Phase 1: Bootstrap & Login

**User stories:** 1, 2, 5, 7

### What to build

Proyek dibuat dari nol dan alur login email & password berjalan end-to-end. Setelah fase ini, pengguna bisa membuka aplikasi, login, melihat halaman `/dashboard` kosong dengan layout berwarna UNISA, logout, dan mereset password lewat email. Halaman terproteksi tidak bisa dibuka tanpa sesi.

Slice ini membuktikan bahwa Next.js → Supabase terhubung, migrasi database berjalan, dan alat validasi (`pnpm typecheck`, `pnpm test`) siap sebelum fitur lain dibangun.

### Acceptance criteria

- [ ] Proyek Next.js dibuat dengan pnpm, Tailwind CSS, shadcn/ui, Vitest, dan TypeScript strict
- [ ] Script `typecheck` dan `test` ada dan lulus
- [ ] Supabase terhubung; migrasi awal membuat tabel `profiles` dengan RLS aktif
- [ ] `/login` menampilkan form email & password yang responsif (desktop + HP)
- [ ] Login berhasil → redirect ke `/dashboard`; login gagal → pesan error yang jelas tanpa membocorkan apakah email terdaftar
- [ ] User dengan `profiles.is_active = false` tidak bisa masuk meski password benar
- [ ] `/reset-password` mengirim email reset dan halaman set password baru berfungsi
- [ ] Semua route selain `/login` dan `/reset-password` redirect ke `/login` tanpa sesi valid
- [ ] Logout menghapus sesi dan redirect ke `/login`
- [ ] Palet warna UNISA terpasang sebagai token Tailwind dan dipakai di layout
- [ ] `.env.example` berisi variabel Supabase yang dibutuhkan

---

## Phase 2: Pengguna & Peran

**User stories:** 3, 4, 6

### What to build

Halaman `/admin/users` khusus Admin untuk mengundang pengguna baru (email + peran Admin/Staf CS), mengubah peran, dan menonaktifkan akun. Navigasi dan akses route menyesuaikan peran: Staf CS hanya melihat Inbox, Kontak, dan Dashboard ringkas.

### Acceptance criteria

- [ ] `/admin/users` hanya bisa diakses Admin; Staf CS diarahkan ke `/inbox`
- [ ] Admin bisa mengundang pengguna dengan email, nama, dan peran; pengguna menerima email undangan dan bisa menetapkan password
- [ ] Admin bisa mengubah peran dan menonaktifkan/mengaktifkan akun
- [ ] Admin tidak bisa menonaktifkan atau menurunkan peran dirinya sendiri (mencegah tidak ada Admin tersisa)
- [ ] Pengguna yang dinonaktifkan langsung kehilangan akses pada request berikutnya
- [ ] Menu navigasi Staf CS hanya berisi Inbox, Kontak, Dashboard
- [ ] Route khusus Admin ditolak di server untuk Staf CS (bukan hanya disembunyikan di menu)
- [ ] Kebijakan RLS `profiles`: user biasa hanya membaca profilnya sendiri; Admin membaca & mengubah semua
- [ ] Test untuk aturan akses per peran

---

## Phase 3: Program Studi & Kontak Manual

**User stories:** 10, 11, 13, 14, 15, 17, 19

### What to build

Admin mengelola daftar program studi di `/knowledge` (tab Program Studi), lalu mengelola kontak di `/contacts`: tambah, edit, beri label, dan cari/filter. Setiap kontak punya jenis, program studi, angkatan, dan status persetujuan. Nomor otomatis dinormalisasi ke E.164.

### Acceptance criteria

- [ ] Tabel `study_programs`, `contacts`, `labels`, `contact_labels` dibuat dengan RLS sesuai peran
- [ ] Admin bisa menambah, mengedit, dan menonaktifkan program studi (nama, jenjang, fakultas)
- [ ] Program studi nonaktif tidak muncul di pilihan form baru, tetapi kontak lama yang memakainya tetap tampil
- [ ] Fungsi normalisasi nomor teruji: `0812-3456-7890`, `62812…`, `+62 812…`, `812…` → `+62812…`; input yang bukan nomor Indonesia valid ditolak dengan pesan jelas
- [ ] Form kontak: nama, nomor, jenis (Calon Mahasiswa/Mahasiswa Baru), program studi, angkatan, label, status persetujuan + tanggal & sumber
- [ ] Nomor duplikat (setelah normalisasi) ditolak dengan tautan ke kontak yang sudah ada
- [ ] Daftar kontak bisa dicari (nama/nomor) dan difilter (jenis, program studi, angkatan, label, status persetujuan), dengan paginasi
- [ ] Status persetujuan tampil sebagai badge (Setuju / Berhenti berlangganan / Belum ada data)
- [ ] Staf CS bisa melihat dan mengedit kontak, tetapi tidak bisa menghapus kontak atau mengubah program studi master

---

## Phase 4: Impor CSV/Excel

**User stories:** 8, 9

### What to build

Halaman `/contacts/import` untuk mengunggah file CSV atau Excel, memetakan kolom file ke field kontak, melihat pratinjau baris valid dan baris ditolak beserta alasannya, lalu menyimpan. Template file contoh bisa diunduh.

### Acceptance criteria

- [ ] Menerima `.csv` dan `.xlsx`; ukuran dan jumlah baris maksimum dibatasi dan ditampilkan
- [ ] File contoh berisi kolom: nama, nomor_whatsapp, jenis, program_studi, angkatan, label, persetujuan, tanggal_persetujuan, sumber_persetujuan
- [ ] Pratinjau memisahkan baris valid, baris ditolak (nomor tidak valid, jenis tidak dikenal, program studi tidak dikenal, angkatan bukan tahun), dan baris duplikat (di dalam file maupun dengan kontak yang sudah ada)
- [ ] Admin memilih perlakuan duplikat: lewati atau perbarui data kontak yang ada
- [ ] Label yang belum ada dibuat otomatis saat impor
- [ ] Impor menyimpan semua baris valid dalam satu transaksi; bila gagal, tidak ada baris yang tersimpan sebagian
- [ ] Ringkasan hasil impor (dibuat, diperbarui, dilewati, ditolak) dan daftar baris ditolak bisa diunduh
- [ ] Kontak hasil impor bersumber `import`
- [ ] Test parsing & validasi untuk CSV dan Excel, termasuk baris kosong dan header beda huruf besar/kecil

---

## Phase 5: Webhook Masuk (tracer ke Kirimdev)

**User stories:** 12, 38, 39, 40, 42, 44, 74

### What to build

Endpoint `POST /api/webhooks/kirimdev` memverifikasi tanda tangan, menyimpan event dengan dedup, langsung membalas 200, dan menjadwalkan job. Worker memproses `message.received`: membuat kontak bila belum ada (jenis `unknown`, sumber `inbound`), membuat/membuka percakapan, menyimpan pesan, dan memperbarui `last_inbound_at`. Inbox baca-saja menampilkan percakapan dan pesannya.

Ini slice pertama yang menembus semua lapisan integrasi: Kirimdev → webhook → database → worker → UI.

### Acceptance criteria

- [ ] Tabel `whatsapp_accounts`, `conversations`, `messages`, `webhook_events`, `jobs` dibuat
- [ ] Worker Node berjalan sebagai proses terpisah dan mengambil job dengan `FOR UPDATE SKIP LOCKED`, dengan retry & backoff
- [ ] Verifikasi signature teruji: valid, salah secret, beberapa `v1` (rotasi), timestamp lewat 300 detik, header hilang/rusak; perbandingan constant-time; body mentah dipakai sebelum parse
- [ ] Signature tidak valid → 401 dan event tidak disimpan
- [ ] Event dengan `X-Kirim-Event-Id` yang sama hanya disimpan & diproses sekali (test retry ganda)
- [ ] Endpoint membalas 200 tanpa menunggu pemrosesan (pemrosesan di worker)
- [ ] `message.received` teks: kontak dibuat bila baru, pesan tersimpan dengan `wamid` unik, `last_inbound_at` diperbarui sesuai timestamp pesan
- [ ] Pesan non-teks (gambar, dokumen, audio, lokasi) tersimpan dengan tipe dan penanda yang jelas
- [ ] Event dari `phone_number_id` yang tidak dikenal ditandai `ignored`, tidak error
- [ ] Event yang gagal diproses ditandai `failed` beserta error-nya dan terlihat di log
- [ ] `/inbox` menampilkan daftar percakapan (terbaru di atas) dan isi pesan, baca-saja
- [ ] Langganan webhook Kirimdev terdokumentasi (event `message.received`, `message.status`) dan secret dibaca dari environment variable

---

## Phase 6: Sinkron Template

**User stories:** 20, 21, 22, 23

### What to build

Halaman `/templates` menampilkan template dari Kirimdev (nama, bahasa, kategori, status, isi, jumlah variabel). Admin bisa sinkron manual; sinkron juga berjalan berkala lewat job `sync_templates`.

### Acceptance criteria

- [ ] Tabel `templates` dibuat dengan unique (akun, nama, bahasa)
- [ ] Adaptor Kirimdev mengambil daftar template dari `GET /v1/{phone_number_id}/templates`, termasuk paginasi bila ada
- [ ] Jumlah variabel dihitung dari placeholder `{{n}}` di komponen body (teruji, termasuk tanpa variabel dan variabel tidak berurutan)
- [ ] Tombol "Sinkron sekarang" untuk Admin; hasil sinkron (jumlah baru/berubah/tidak aktif) ditampilkan
- [ ] Template yang hilang atau tidak lagi `approved` ditandai tidak tersedia dan tidak bisa dipilih di kampanye baru
- [ ] Gagal sinkron (API key salah, jaringan) menampilkan pesan error tanpa menghapus data template lama
- [ ] Respons 429 dihormati sesuai `Retry-After`

---

## Phase 7: Inbox Staf CS

**User stories:** 18, 59, 60, 61, 62, 63, 64, 65, 66

### What to build

Inbox menjadi interaktif. Staf CS melihat antrian percakapan mode `human` (paling lama menunggu di atas) beserta alasan pengalihan, mengambil percakapan, membalas teks bebas saat jendela 24 jam terbuka, atau mengirim template saat tertutup, lalu menyelesaikan atau mengembalikan ke AI. Pesan baru muncul realtime. Profil kontak di samping percakapan menampilkan data kontak dan kampanye yang pernah diterima. Pada fase ini, percakapan masuk dari Fase 5 bisa dialihkan ke mode `human` secara manual oleh Admin, karena AI baru ada di Fase 11.

### Acceptance criteria

- [ ] Tab inbox: Menunggu staf · Milik saya · Semua (khusus Admin)
- [ ] Antrian "Menunggu staf" diurutkan dari pesan masuk terlama yang belum dibalas
- [ ] Alasan pengalihan tampil sebagai badge
- [ ] "Ambil percakapan" mengisi `assigned_to`; dua staf yang mengambil bersamaan → hanya satu yang berhasil, yang lain mendapat pesan bahwa sudah diambil
- [ ] Indikator jendela 24 jam (terbuka + sisa waktu / tertutup) berdasarkan `last_inbound_at`
- [ ] Jendela terbuka: kirim teks bebas via adaptor Kirimdev dengan `Idempotency-Key`; pesan tersimpan sebagai `outbound` / `staff`
- [ ] Jendela tertutup: input teks bebas dinonaktifkan dan tersedia pengiriman template beserta isian variabelnya
- [ ] Error `outside_24h_window` dari Kirimdev ditampilkan jelas dan tidak di-retry
- [ ] Pesan masuk baru muncul tanpa reload (Supabase Realtime)
- [ ] Tombol "Selesaikan" (status `resolved`) dan "Kembalikan ke AI" (mode `ai`, lepas assignment)
- [ ] `message.status` memperbarui status pesan keluar sebagai state machine per `wamid` (tidak pernah turun, misal `read` tidak ditimpa `delivered`); teruji dengan urutan event acak
- [ ] Panel profil kontak: data kontak, label, status persetujuan, dan daftar kampanye yang pernah diterima

---

## Phase 8: Kampanye — Susun & Uji

**User stories:** 16, 24, 25, 26, 27, 28, 29, 30

### What to build

Admin membuat kampanye di `/campaigns/new`: nama, jenis (Promosi Kampus / Informasi), template approved, pemetaan variabel ke field kontak atau teks tetap, brief untuk AI, dan filter audiens (jenis, program studi, angkatan, label, kontak terpilih). Pratinjau menampilkan pesan dengan data kontak contoh dan jumlah penerima final setelah aturan persetujuan. Kampanye uji bisa dikirim ke nomor internal. Kata kunci berhenti pada pesan masuk mengubah status kontak menjadi `opted_out`.

### Acceptance criteria

- [ ] Tabel `campaigns` dan `campaign_recipients` dibuat dengan unique (campaign, contact)
- [ ] Wizard kampanye menyimpan draft yang bisa dilanjutkan
- [ ] Pemetaan variabel wajib lengkap sesuai jumlah variabel template; field kontak yang kosong punya teks pengganti default yang diisi Admin
- [ ] Filter audiens bisa dikombinasikan (AND antar kriteria, OR di dalam satu kriteria); jumlah penerima diperbarui saat filter berubah
- [ ] Aturan persetujuan teruji: Promosi hanya `opted_in`; Informasi semua kecuali `opted_out`; kontak `opted_out` tidak pernah lolos ke kampanye Promosi
- [ ] Pratinjau menampilkan pesan ter-render untuk minimal satu kontak contoh dan jumlah yang dikecualikan beserta alasannya
- [ ] Peringatan tampil bila jumlah penerima melebihi `daily_recipient_warning`
- [ ] Kirim uji ke 1–5 nomor internal tanpa mengubah status kampanye; hasil kirim uji ditampilkan
- [ ] Kata kunci berhenti (tidak peka huruf besar/kecil, pesan utuh) mengubah kontak jadi `opted_out`, mengirim satu konfirmasi, dan tercatat; teruji untuk variasi seperti "stop", " BERHENTI "
- [ ] Kampanye Informasi dengan template kategori Marketing menampilkan peringatan biaya/kategori

---

## Phase 9: Kampanye — Kirim & Pantau

**User stories:** 31, 32, 33, 34, 35, 36, 37, 41

### What to build

Kampanye bisa dikirim sekarang atau dijadwalkan (WIB). Saat mulai, daftar penerima dibekukan ke `campaign_recipients` dengan `idempotency_key` masing-masing. Worker mengirim template per penerima dengan laju terbatas, memperbarui status dari respons dan event `message.status`, serta mendukung jeda, lanjut, batal, dan kirim ulang penerima yang gagal sementara. Halaman detail kampanye menampilkan progres realtime dan daftar gagal.

### Acceptance criteria

- [ ] **Sebelum mulai fase ini:** bentuk respons `POST /v1/{phone_number_id}/messages` (apakah memuat `wamid`) sudah dipastikan dari OpenAPI Kirimdev dan dicatat; bila tidak memuat `wamid`, strategi pencocokan status ditentukan dulu
- [ ] Jadwal disimpan UTC, diinput & ditampilkan WIB; kampanye terjadwal mulai otomatis pada waktunya
- [ ] Penerima dibekukan saat kampanye mulai; kontak yang berubah jadi `opted_out` sebelum giliran kirim dilewati (`skipped`)
- [ ] Laju kirim tidak melebihi `send_rate_per_minute` (teruji dengan jam tiruan)
- [ ] Setiap penerima dikirim paling banyak sekali: `Idempotency-Key` dibuat sebelum request dan dipakai ulang saat retry; worker restart di tengah batch tidak menghasilkan kiriman ganda (teruji)
- [ ] 429 → tunggu `Retry-After` × 1,0–1,25; `130429` → retry dengan backoff; `quota_exceeded` → gagal sementara; `marketing_opted_out` → gagal + kontak `opted_out`; nomor tidak terdaftar → gagal permanen
- [ ] Jeda menghentikan pengambilan batch berikutnya; lanjut meneruskan dari penerima `pending`; batal menandai sisa penerima `skipped`
- [ ] Detail kampanye: hitungan antre/terkirim/diterima/dibaca/gagal/dibalas, diperbarui realtime
- [ ] Daftar penerima gagal dengan alasan, bisa difilter dan diunduh
- [ ] "Kirim ulang yang gagal sementara" hanya mengantrikan penerima `failed` dengan error sementara, dengan `Idempotency-Key` baru
- [ ] Kampanye selesai otomatis ketika tidak ada penerima `pending`/`queued`
- [ ] Pesan kampanye tersimpan juga di percakapan kontak sebagai `outbound` / `campaign`

---

## Phase 10: Knowledge Base & Uji AI

**User stories:** 67, 68, 69, 70, 71

### What to build

Admin mengisi knowledge base di `/knowledge` (deskripsi program studi untuk AI, FAQ per kategori, catatan informasi) dan pengaturan AI di `/settings/ai` (instruksi gaya, model OpenRouter, link pendaftaran online, ambang confidence, kata kunci berhenti, saklar balasan otomatis). Halaman `/settings/ai/playground` mengirim pesan contoh, dengan pilihan "sebagai kontak" dan "konteks kampanye", ke pipeline AI yang sama dengan produksi lalu menampilkan balasan, intent, confidence, keputusan alih, token, dan biaya, tanpa mengirim WhatsApp.

### Acceptance criteria

- [ ] Tabel `faqs`, `knowledge_notes`, `ai_settings`, `ai_runs` dibuat; `ai_settings` punya satu baris default
- [ ] CRUD FAQ (kategori, pertanyaan, jawaban, aktif) dan catatan informasi
- [ ] Field deskripsi AI untuk tiap program studi
- [ ] Validasi link pendaftaran (harus URL `https://`)
- [ ] Adaptor OpenRouter: request chat completion, timeout 20 detik, 2 retry untuk 429/5xx/timeout, error 401/402 tidak di-retry dan ditampilkan jelas
- [ ] Penyusun prompt teruji: memuat instruksi sistem tetap, gaya, program studi & FAQ aktif saja, catatan aktif, brief kampanye, data kontak, dan riwayat terakhir dengan batas jumlah
- [ ] Output AI divalidasi skema JSON (`reply`, `intent`, `confidence`, `needs_handover`, `handover_reason`); output tidak valid → hasil `error`
- [ ] Mesin keputusan teruji (fungsi murni): intent + confidence + pengaturan → balas / alih ke staf (dengan alasan) / opt-out
- [ ] Intent `registration_interest` → link pendaftaran disisipkan sistem; bila link belum diatur → alih ke staf
- [ ] Playground memakai pipeline yang sama, tidak mengirim WhatsApp, dan mencatat `ai_runs` dengan `is_playground = true`
- [ ] Biaya & token tiap panggilan tercatat dari field `usage` respons

---

## Phase 11: Balasan AI Otomatis

**User stories:** 43, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58

### What to build

Pesan masuk di percakapan mode `ai` menjadwalkan job `ai_reply` dengan debounce. Job mengaitkan balasan ke kampanye terakhir (7 hari), memanggil pipeline AI dari Fase 10, lalu mengirim balasan bila jendela terbuka, atau mengalihkan ke staf dengan pemberitahuan sopan. Percakapan mode `human` tidak dibalas AI. Pesan non-teks dan kegagalan AI ditangani sesuai aturan.

### Acceptance criteria

- [ ] Atribusi kampanye teruji: kampanye terakhir dengan status sent/delivered/read dalam `attribution_days`; `campaign_recipients.replied_at` diisi hanya pada balasan pertama
- [ ] Debounce teruji: beberapa pesan dalam `debounce_seconds` → satu panggilan AI yang memuat semuanya; hanya satu job `ai_reply` aktif per percakapan
- [ ] AI tidak dipanggil bila `auto_reply_enabled` mati, mode `human`, atau pesan adalah kata kunci berhenti
- [ ] Jendela 24 jam dicek tepat sebelum mengirim; bila tertutup, tidak mengirim teks bebas dan percakapan dialihkan ke staf
- [ ] Balasan AI dikirim dengan `Idempotency-Key` dan tersimpan sebagai `outbound` / `ai`; retry job tidak mengirim balasan ganda (teruji)
- [ ] Alih ke staf: mode `human`, `handover_reason` terisi, satu pesan pemberitahuan sopan dikirim bila jendela terbuka, muncul di antrian inbox
- [ ] Error OpenRouter setelah retry, atau output tidak valid → alih ke staf dengan alasan "error AI"
- [ ] Pesan non-teks → AI meminta penerima menulis pertanyaannya; bila berulang atau berupa dokumen → alih ke staf
- [ ] Setiap panggilan tercatat di `ai_runs` (model, token, biaya, latency, intent, outcome)
- [ ] Uji end-to-end dengan fake adaptor: webhook pesan masuk → job → AI → balasan terkirim dan tersimpan; dan skenario alih ke staf

---

## Phase 12: Dashboard & Pemantauan

**User stories:** 72, 73

### What to build

`/dashboard` untuk Admin menampilkan ringkasan kinerja, dan `/settings/integrations` menampilkan status koneksi. Staf CS melihat versi ringkas (antrian menunggu, percakapan miliknya).

### Acceptance criteria

- [ ] Kartu ringkasan: kampanye aktif, pesan terkirim & gagal (periode bisa dipilih), tingkat balasan per kampanye, jumlah intent `registration_interest`, percakapan menunggu staf, biaya AI bulan berjalan (WIB)
- [ ] Angka dashboard teruji terhadap data contoh (query agregat)
- [ ] `/settings/integrations`: uji API key Kirimdev (panggilan baca), waktu webhook terakhir diterima, jumlah event gagal 24 jam terakhir, uji API key OpenRouter
- [ ] Log event webhook bisa difilter per status dan event gagal bisa diproses ulang
- [ ] Dashboard Staf CS hanya menampilkan data operasional, tanpa biaya dan statistik kampanye

---

## Phase 13: Deployment & Production Hardening

**User stories:** semua (kesiapan produksi)

### What to build

Konfigurasi deployment ke VPS dengan Docker Compose (web, worker, Nginx), HTTPS Let's Encrypt, environment variables untuk semua secret, health check, dan panduan setup langganan webhook Kirimdev.

### Acceptance criteria

- [ ] `Dockerfile` untuk web dan worker, plus `docker-compose.yml`, bisa di-build tanpa error
- [ ] Nginx reverse proxy ke web; HTTPS aktif via Certbot
- [ ] Semua secret (Supabase, Kirimdev API key, webhook secret, OpenRouter key) dari environment variables; `.env.example` lengkap; tidak ada secret di repo
- [ ] `GET /api/health` memeriksa koneksi database dan menampilkan status worker (heartbeat)
- [ ] `restart: always` untuk semua container
- [ ] Ukuran body maksimum endpoint webhook dibatasi
- [ ] README: setup lokal, migrasi, menjalankan worker, membuat langganan webhook Kirimdev, deploy VPS
- [ ] Uji asap di produksi: login, kirim kampanye uji ke nomor internal, balasan diterima dan dibalas AI
