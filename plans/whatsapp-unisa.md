# Plan: UNISA WhatsApp Hub — Promosi Kampus & Informasi Mahasiswa Baru

> Source PRD: plans/prd-whatsapp-unisa.md · Istilah: GLOSSARY.md · Keputusan: docs/adr/

## Architectural Decisions

Keputusan durable yang berlaku di semua fase:

- **Routes (UI):** `/login` · `/reset-password` · `/dashboard` · `/inbox` · `/inbox/[conversationId]` · `/contacts` · `/contacts/[id]` · `/contacts/import` · `/campaigns` · `/campaigns/new` · `/campaigns/[id]` · `/templates` · `/knowledge` (Program Studi, FAQ, catatan) · `/settings/ai` · `/settings/ai/playground` · `/settings/integrations` · `/admin/users`
- **Routes (API, runtime Node):** `POST /api/webhooks/kirimdev` · `POST /api/jobs/run` (diproteksi header secret) · `GET /api/health`
- **Akses per peran:** Admin → semua. Staf CS → `/inbox*`, `/contacts`, `/contacts/[id]` (tanpa impor & hapus), `/dashboard` ringkas; route lain → redirect `/inbox`. Ditegakkan di server dan RLS.
- **Schema (Supabase Postgres):** tabel dikelompokkan per bidang sejak 1 Desember 2026: `pengguna` (profiles), `kontak` (contacts, contact_labels, labels, consent_events, study_programs), `pesan` (whatsapp_accounts, conversations, messages, templates), `kampanye` (campaigns, campaign_recipients), `sistem` (jobs, webhook_events, runner_heartbeats, audit_log, ai_settings, rate_buckets), `private` (fungsi RLS). Kode tidak menggabung tabel lintas schema dalam satu query. Lihat `docs/database-schema.md`.
  - `profiles` — id (= auth.users.id), name, role (admin|cs), is_active, created_at
  - `whatsapp_accounts` — id, phone_number_id, display_number, name
  - `study_programs` — id, name, level, faculty, ai_description, is_active
  - `contacts` — id, phone_e164 (unique), name, contact_type (calon_mahasiswa|mahasiswa_baru|unknown), study_program_id?, cohort_year?, source (import|manual|inbound), consent_status (opted_in|opted_out|unknown), consent_at?, consent_source?, last_inbound_at?, created_at, updated_at
  - `consent_events` — id, contact_id, status, source, recorded_by?, created_at
  - `labels` — id, name (unique) · `contact_labels` — contact_id, label_id
  - `templates` — id, whatsapp_account_id, name, language, category, status, components (jsonb), variable_count, available, synced_at · unique (whatsapp_account_id, name, language)
  - `campaigns` — id, name, kind (promosi|informasi), template_id, variable_mapping (jsonb), ai_brief, audience_filter (jsonb), scheduled_at?, status (draft|scheduled|running|paused|completed|cancelled), paused_reason?, stats (jsonb, untuk kampanye selesai), created_by, created_at
  - `campaign_recipients` — id, campaign_id, contact_id, resolved_params (jsonb), idempotency_key (uuid), wamid?, status (pending|queued|sent|delivered|read|failed|skipped), error_code?, error_message?, retryable, queued_at?, sent_at?, delivered_at?, read_at?, failed_at?, replied_at? · unique (campaign_id, contact_id)
  - `conversations` — id, contact_id, whatsapp_account_id, mode (ai|human), status (open|resolved), handover_reason?, assigned_to?, attributed_campaign_id?, last_message_at · unique (contact_id, whatsapp_account_id)
  - `messages` — id, conversation_id, direction (inbound|outbound), sender (contact|ai|staff|campaign), type, body?, wamid? (unique), status?, error_code?, idempotency_key?, raw (jsonb), sent_by_user_id?, provider_timestamp?, created_at
  - `faqs` — id, category, question, answer, is_active · `knowledge_notes` — id, title, body, is_active
  - `ai_settings` — satu baris: style_instructions, model, auto_reply_enabled, confidence_threshold (0.6), registration_url?, stop_keywords ({STOP,BERHENTI}), debounce_seconds (8), attribution_days (7), send_rate_per_minute (60), daily_recipient_warning (250)
  - `ai_runs` — id, conversation_id?, model, prompt_tokens, completion_tokens, cost, latency_ms, intent?, confidence?, outcome (replied|handover|error), error?, is_playground, created_at
  - `webhook_events` — id, event_id (unique), event_type, source (meta|kirim), payload (jsonb), status (received|processed|failed|ignored), error?, received_at, processed_at?
  - `jobs` — id, type, payload (jsonb), status (pending|running|done|failed), run_at, attempts, max_attempts, locked_until?, last_error?, dedupe_key? (unique selama pending/running), created_at
  - `rate_buckets` — whatsapp_account_id, tokens, refilled_at
  - `audit_log` — id, actor_id, action, entity_type, created_at, note (tanpa data pribadi)
  - `runner_heartbeats` — id, started_at, finished_at?, jobs_done
- **Key models:** Contact, StudyProgram, ConsentEvent, Template, Campaign, CampaignRecipient, Conversation, Message, AiSettings, AiRun, WebhookEvent, Job
- **Auth:** Supabase Auth email & password; peran di `profiles.role`; pengguna nonaktif ditolak di server dan RLS.
- **Third-party boundaries & seam test:** adaptor **Kirimdev** (kirim pesan, daftar Template, verifikasi tanda tangan, parse event), adaptor **OpenRouter** (chat completion → output terstruktur), dan **Clock**. Hanya tiga ini yang dipalsukan di test; database memakai project Supabase test di cloud.
- **Job runner (ADR 0003):** job diklaim lewat fungsi Postgres `FOR UPDATE SKIP LOCKED` via RPC; runner bekerja ≤ 50 detik per pemicuan. Pemicu: Supabase Cron (pg_cron + pg_net) tiap 10 detik selama di Vercel; proses PM2 saat di VPS. Tipe job: `process_webhook_event`, `send_campaign_batch`, `ai_reply`, `sync_templates`.
- **Kirimdev:** base `https://api.kirimdev.com/v1`, Bearer key; kirim `POST /v1/{phone_number_id}/messages` + `Idempotency-Key` (UUIDv4, disimpan sebelum request); Template `GET /v1/{phone_number_id}/templates`; webhook HMAC-SHA256 `"{t}.{raw_body}"`, toleransi 300 detik, dedup `X-Kirim-Event-Id`, balas 2xx < 10 detik.
- **OpenRouter:** `POST https://openrouter.ai/api/v1/chat/completions`, model dari `ai_settings.model`, timeout 20 detik + 2 retry.
- **Format:** nomor E.164 `+62…`; timestamp UTC di DB; tampilan & jadwal WIB (Asia/Jakarta).
- **Kolaborasi & deploy (ADR 0004):** GitHub `RonaKaali/WHATSAPP-SHARE-UNISA`, branch + pull request ke `main`; GitHub Actions menjalankan typecheck + test; Vercel deploy dari GitHub (main → produksi, PR → preview); nanti VPS (Node + PM2 + Nginx + Let's Encrypt). Tanpa Docker.
- **Tech stack:** Next.js (App Router) · Tailwind CSS · shadcn/ui · Supabase · pnpm · Vitest
- **Warna:** Primary `#008F5A` · Primary Dark `#005F3D` · Deep Forest `#173B2E` · Lime `#D7E83F` · Gold `#D6B342` · Surface `#F3FBF7` / `#EAF7F0` · Border `#D3E9DD` / `#E8ECEF` · Teks `#27343D` / `#6E7A82`

---

## Phase 1: Bootstrap, Login & Pipeline Test

**User stories:** 1, 2, 5, 7

### What to build

Proyek dibuat dari nol dan login email & password berjalan end-to-end, termasuk pipeline kualitasnya. Setelah fase ini, pengguna bisa membuka aplikasi di Vercel, login, melihat `/dashboard` kosong dengan layout berwarna UNISA, logout, dan mereset password. Setiap push ke GitHub menjalankan typecheck dan test terhadap project Supabase test.

Slice ini juga menetapkan pola test yang dipakai semua fase: helper database test, adaptor palsu (Kirimdev, OpenRouter), dan Clock palsu.

### Acceptance criteria

- [x] Proyek Next.js dengan pnpm, Tailwind CSS, shadcn/ui, Vitest, TypeScript strict; script `typecheck` dan `test` lulus
- [x] Migrasi SQL tersimpan di repo dan bisa dijalankan ke project Supabase test maupun produksi
- [x] Helper test: menyiapkan/membersihkan data di project Supabase test, membuat user test per peran, dan test database berjalan berurutan
- [x] Interface adaptor Kirimdev, OpenRouter, dan Clock tersedia beserta versi palsunya untuk test (belum ada implementasi sungguhan selain Clock)
- [x] Tabel `profiles` dengan RLS; profil dibuat saat user baru terdaftar
- [x] `/login` responsif (desktop + HP); login gagal menampilkan pesan yang tidak membocorkan apakah email terdaftar
- [x] User nonaktif ditolak meski password benar (test)
- [ ] `/reset-password` mengirim email reset dan halaman set password baru berfungsi — *kode selesai; perlu template email + SMTP Supabase untuk uji ujung-ke-ujung*
- [x] Semua route selain `/login` dan `/reset-password` redirect ke `/login` tanpa sesi valid (test)
- [x] Logout menghapus sesi *(belum ada test otomatis)*
- [x] Palet UNISA terpasang sebagai token Tailwind
- [x] GitHub Actions menjalankan `pnpm typecheck` dan `pnpm test` di setiap push, dengan secret project Supabase test milik CI _(terkonfirmasi: 6 run CI berturut-turut sukses sejak Fase 4; belum pernah diuji di pull request karena semua kerja langsung ke `main`)_
- [x] Repo terhubung ke Vercel; `main` ter-deploy _(terkonfirmasi: https://whatsapp-share-unisa.vercel.app merespons 200; preview pull request belum teruji karena belum pernah ada pull request)_
- [x] `.env.example` mencantumkan variabel yang dibutuhkan; tidak ada secret di repo

---

## Phase 2: Pengguna & Peran

**User stories:** 3, 4, 6, 8

### What to build

Halaman `/admin/users` khusus Admin untuk mengundang pengguna (email, nama, peran), mengubah peran, dan menonaktifkan akun. Navigasi dan akses menyesuaikan peran.

### Acceptance criteria

- [x] `/admin/users` hanya untuk Admin; Staf CS diarahkan ke `/inbox` (ditolak di server, bukan hanya disembunyikan)
- [ ] Undangan email: pengguna menerima email dan menetapkan password — *kode & pesan error selesai; pengiriman menunggu SMTP Supabase*
- [x] Admin bisa mengubah peran dan menonaktifkan/mengaktifkan akun; akses hilang pada request berikutnya
- [x] Admin tidak bisa menonaktifkan atau menurunkan peran dirinya sendiri, dan sistem menolak perubahan yang membuat Admin aktif = 0 (test)
- [x] Menu Staf CS hanya Inbox, Kontak, Dashboard
- [x] RLS `profiles`: user membaca profilnya sendiri; Admin membaca & mengubah semua (test per peran)
- [x] Perubahan peran tercatat di `audit_log`

---

## Phase 3: Program Studi & Kontak Manual

**User stories:** 13, 14, 17, 18, 19, 22, 23, 28, 29

### What to build

Admin mengelola Program Studi di `/knowledge`, lalu Kontak di `/contacts`: tambah, edit, label, cari/filter, dan catat Persetujuan. Nomor dinormalisasi ke E.164.

### Acceptance criteria

- [x] Tabel `study_programs`, `contacts`, `consent_events`, `labels`, `contact_labels` dengan RLS per peran _(migrasi 0005–0007; ringkasan di `docs/database-schema.md`)_
- [x] CRUD Program Studi; Program Studi nonaktif hilang dari pilihan baru tetapi tetap tampil di Kontak lama _(tidak dihapus, hanya dinonaktifkan; 7 Program Studi resmi UNISA Bandung sudah diisi lewat `supabase/seed/study_programs.sql`)_
- [x] Normalisasi nomor teruji: `0812-3456-7890`, `62812…`, `+62 812…`, `812…` → `+62812…`; nomor yang bukan seluler Indonesia ditolak dengan pesan jelas
- [x] Form Kontak: nama, nomor, jenis, Program Studi, Angkatan (tahun 4 digit), label, Persetujuan (status, tanggal, sumber)
- [x] Nomor duplikat setelah normalisasi ditolak, dengan tautan ke Kontak yang ada
- [x] Cari (nama/nomor) dan filter (jenis, Program Studi, Angkatan, label, Persetujuan) dengan paginasi
- [x] Badge Persetujuan: Setuju / Berhenti Berlangganan / Belum ada data
- [x] Setiap perubahan Persetujuan menambah `consent_events`; mengubah dari Berhenti Berlangganan ke Setuju hanya bisa oleh Admin dan wajib tanggal + sumber (test)
- [x] Staf CS bisa melihat & mengedit Kontak tetapi tidak bisa menghapus, mengimpor, atau mengubah Persetujuan menjadi Setuju _(menghapus belum tersedia bagi siapa pun sampai Fase 8; batas impor diterapkan di Fase 4)_

---

## Phase 4: Impor CSV/Excel

**User stories:** 10, 11, 12

### What to build

`/contacts/import`: unggah CSV/Excel, petakan kolom, pratinjau baris valid / ditolak / duplikat, pilih perlakuan duplikat, simpan. File contoh bisa diunduh.

### Acceptance criteria

- [x] Menerima `.csv` dan `.xlsx`; batas ukuran & jumlah baris ditampilkan _(5 MB, 5.000 baris; `.xls` lama ditolak dengan pesan jelas)_
- [x] File contoh: nama, nomor_whatsapp, jenis, program_studi, angkatan, label, persetujuan, tanggal_persetujuan, sumber_persetujuan
- [x] Pratinjau memisahkan valid, ditolak (dengan alasan per baris), dan duplikat (di dalam file dan dengan data yang ada)
- [x] Perlakuan duplikat: lewati atau perbarui _(perbarui tidak mengosongkan data lama dari sel kosong; label ditambahkan)_
- [x] Label baru dibuat otomatis; Program Studi tidak dikenal → baris ditolak
- [x] Penyimpanan atomik: gagal → tidak ada baris tersimpan sebagian (test) _(fungsi `import_contacts`, migrasi 0008)_
- [x] Ringkasan hasil (dibuat, diperbarui, dilewati, ditolak) + unduhan baris ditolak
- [x] Kontak hasil impor bersumber `import`; Persetujuan dari impor tercatat di `consent_events`
- [x] Test parsing CSV & Excel: header beda huruf besar/kecil, baris kosong, nomor dalam format angka Excel

---

## Phase 5: Webhook Masuk & Job Runner (tracer ke Kirimdev)

**User stories:** 15, 59, 60, 61, 63, 64, 66, 67

### What to build

Endpoint webhook memverifikasi tanda tangan, menyimpan event dengan dedup, langsung membalas 200, dan membuat job. Job runner memproses `message.received`: membuat Kontak Belum Dikenal bila nomor baru, membuka Percakapan, menyimpan pesan, dan memperbarui waktu pesan masuk terakhir. Supabase Cron memicu runner. Inbox baca-saja menampilkan Percakapan.

Slice pertama yang menembus semua lapisan: Kirimdev → webhook → database → job runner → UI.

### Acceptance criteria

- [x] Tabel `whatsapp_accounts`, `conversations`, `messages`, `webhook_events`, `jobs`, `runner_heartbeats` dibuat
- [x] Fungsi klaim job (`FOR UPDATE SKIP LOCKED`, `locked_until`) dipanggil via RPC; dua runner bersamaan tidak pernah mengambil job yang sama (test)
- [x] Runner berhenti mengambil job setelah batas 50 detik (test dengan Clock palsu); job gagal di-retry dengan backoff sampai `max_attempts`
- [x] `/api/jobs/run` menolak request tanpa secret yang benar
- [x] Supabase Cron + pg_net memanggil runner tiap 10 detik (migrasi/skrip setup tercatat di repo) _(skrip `supabase/setup/job-runner-cron.sql`; diaktifkan setelah secret Kirimdev tersedia)_
- [x] Verifikasi tanda tangan teruji: valid, secret salah, beberapa `v1`, timestamp > 300 detik, header hilang/rusak; memakai body mentah dan perbandingan constant-time
- [x] Tanda tangan tidak valid → 401, tidak disimpan
- [x] Event dengan `X-Kirim-Event-Id` sama disimpan & diproses sekali (test kiriman ganda) _(untuk `message.status`, status ikut dalam kunci karena ID event Meta = wamid)_
- [x] Endpoint membalas 200 tanpa menunggu pemrosesan
- [x] `message.received` teks: Kontak Belum Dikenal dibuat bila baru (sumber `inbound`), pesan tersimpan dengan `wamid` unik, `last_inbound_at` = timestamp pesan
- [x] Pesan non-teks tersimpan dengan tipe & penanda jelas
- [x] `phone_number_id` tidak dikenal → event `ignored`, tanpa error berulang
- [x] Event gagal → `failed` + error tersimpan
- [x] `/inbox` baca-saja menampilkan daftar Percakapan (terbaru di atas) dan isinya
- [x] Langkah membuat langganan webhook Kirimdev (`message.received`, `message.status`) terdokumentasi; secret dari environment variable _(`docs/setup-kirimdev.md`)_

---

## Phase 6: Sinkron Template

**User stories:** 30, 31, 32, 33, 34

### What to build

`/templates` menampilkan Template dari Kirimdev. Admin bisa sinkron manual; sinkron juga berjalan berkala lewat job `sync_templates`.

### Acceptance criteria

- [x] Adaptor Kirimdev (implementasi sungguhan) mengambil Template dari `GET /v1/{phone_number_id}/templates`, termasuk paginasi bila ada _(cursor `next_cursor`; diuji dengan fetch tiruan dan server tiruan; belum diuji dengan key asli)_
- [x] Jumlah variabel dihitung dari placeholder `{{n}}` body (test: tanpa variabel, berulang, tidak berurutan)
- [x] Tombol "Sinkron sekarang" (Admin) menampilkan jumlah baru / berubah / tidak tersedia
- [x] Template hilang atau tidak `approved` → `available = false`, tidak bisa dipilih di Kampanye baru
- [x] Sinkron gagal (API key salah, jaringan) → pesan error, data lama tetap (test)
- [x] 429 dihormati sesuai `Retry-After` _(header tidak terdokumentasi di OpenAPI Kirimdev; tanpa header menunggu 60 detik)_

---

## Phase 7: Inbox Staf CS

**User stories:** 9, 16, 24, 62, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96

### What to build

Inbox interaktif: antrian "Menunggu staf", ambil Percakapan, balas pesan bebas dalam Jendela Layanan atau kirim Template saat tertutup, tandai pesan gagal, selesaikan, kembalikan ke Mode AI. Admin bisa mengalihkan Percakapan ke staf secara manual (AI baru ada di Fase 12). Panel profil Kontak di samping Percakapan.

### Acceptance criteria

_Selesai dibangun dan teruji dengan Kirimdev tiruan (migrasi 0012–0013, 13 test database, 19 cek uji browser). Aktif setelah API key Kirimdev dari atasan terpasang._

- [x] Tab: Menunggu staf · Milik saya · Semua (Admin)
- [x] "Menunggu staf" diurutkan dari pesan masuk terlama yang belum dibalas; alasan Pengalihan ke Staf tampil sebagai badge
- [x] Ambil Percakapan atomik: dua staf bersamaan → satu berhasil, yang lain diberi tahu (test)
- [x] Indikator Jendela Layanan (terbuka + sisa waktu / tertutup) dari `last_inbound_at` (test dengan Clock palsu)
- [x] Jendela terbuka: balasan bebas via adaptor Kirimdev dengan `Idempotency-Key` disimpan lebih dulu; tersimpan sebagai `outbound` / `staff`
- [x] Jendela tertutup: input bebas nonaktif; pengiriman Template + isian variabel tersedia
- [x] Pesan gagal ditandai beserta alasannya dan bisa dikirim ulang; `outside_24h_window` tidak di-retry otomatis
- [x] Kontak Berhenti Berlangganan tetap bisa dibalas saat jendela terbuka
- [x] `message.status` memperbarui status pesan sebagai state machine per `wamid` yang tidak mundur (test dengan urutan event acak)
- [x] Pesan baru muncul tanpa reload (Supabase Realtime) _(uji browser: pesan baru & status Dibaca muncul tanpa muat ulang)_
- [x] "Selesaikan" dan "Kembalikan ke Mode AI"; Admin bisa "Alihkan ke staf" manual
- [x] Staf CS dinonaktifkan → Percakapan miliknya kembali ke antrian (test)
- [x] Staf CS bisa mengubah jenis Kontak Belum Dikenal dari panel profil
- [x] Panel profil: data Kontak, label, Persetujuan, Kampanye yang pernah diterima _(tampil "Belum ada" sampai Kampanye dibangun di Fase 9–10)_

---

## Phase 8: Penghapusan Data Kontak

**User stories:** 25, 26, 27

### What to build

Admin menghapus permanen sebuah Kontak beserta Percakapan, pesan, dan data terkaitnya atas permintaan pemilik data, dengan konfirmasi ketik ulang nomor. Penghapusan tercatat di `audit_log` tanpa data pribadi.

### Acceptance criteria

- [x] Tombol hapus hanya untuk Admin, dengan dialog konfirmasi yang mewajibkan ketik ulang nomor
- [x] Menghapus `contacts` beserta `conversations`, `messages`, `contact_labels`, `consent_events`, `campaign_recipients` miliknya _(ditambahkan saat tabelnya dibuat di Fase 10)_, dan payload `webhook_events` yang memuat nomor itu (test: tidak ada sisa baris)
- [x] `audit_log` mencatat aktor, waktu, aksi, tanpa nomor/nama (test)
- [x] Statistik Kampanye yang sudah selesai tidak berubah setelah penghapusan _(test di Fase 10: `send.db.test.ts`)_
- [x] Pesan masuk berikutnya dari nomor itu membuat Kontak Belum Dikenal baru (test)
- [x] Staf CS tidak bisa menghapus (ditolak di server & RLS)

---

## Phase 9: Kampanye — Susun & Uji

**User stories:** 20, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46

### What to build

`/campaigns/new`: nama, jenis, Template tersedia, pemetaan variabel + teks pengganti, Brief Kampanye, Filter Audiens gabungan. Pratinjau pesan, jumlah penerima final, jumlah dikecualikan + alasan, peringatan batas harian dan kategori Template. Draft bisa disimpan. Kirim Uji ke nomor internal. Kata Kunci Berhenti mulai berlaku di pesan masuk.

### Acceptance criteria

_Selesai dibangun dan teruji (migrasi 0014; 19 test unit, 14 test database, 29 cek uji browser dengan Kirimdev tiruan). `ai_settings` dibuat lebih awal di fase ini (Kata Kunci Berhenti & batas harian); halaman pengaturannya tetap di Fase 11. Tombol kirim/jadwal ada di Fase 10._

- [x] Tabel `campaigns` dan `campaign_recipients` (unik campaign + contact) _(kunci Template/variabel/Filter Audiens setelah mulai sudah dijaga trigger database)_
- [x] Draft tersimpan dan bisa dilanjutkan
- [x] Pemetaan variabel wajib lengkap; teks pengganti dipakai bila field Kontak kosong (test)
- [x] Filter Audiens: AND antar kriteria, OR di dalam satu kriteria (test); jumlah penerima diperbarui saat filter berubah _(kriteria: jenis Kontak, Program Studi, Angkatan, label, pilihan Kontak manual)_
- [x] Aturan Persetujuan (test): Kampanye Promosi hanya `opted_in`; Kampanye Informasi semua kecuali `opted_out`
- [x] Pratinjau render untuk Kontak contoh + jumlah dikecualikan per alasan
- [x] Kampanye tanpa penerima atau variabel belum lengkap tidak bisa dikirim (test)
- [x] Peringatan bila penerima > `daily_recipient_warning`, dan bila Kampanye Informasi memakai Template Marketing
- [x] Kirim Uji ke 1–5 nomor internal tanpa mengubah status Kampanye; hasil ditampilkan
- [x] Kata Kunci Berhenti (pesan utuh, tidak peka huruf besar/kecil & spasi tepi) → `opted_out` + `consent_events` + satu konfirmasi (test variasi "stop", " BERHENTI ", dan "stop dulu ya" yang bukan kata kunci)

---

## Phase 10: Kampanye — Kirim & Pantau

**User stories:** 21, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58

### What to build

Kirim sekarang atau jadwalkan (WIB). Saat mulai, penerima dibekukan dengan `idempotency_key` masing-masing. Job `send_campaign_batch` mengirim Template berlaju sesuai token bucket di database, memperbarui status dari respons dan `message.status`, mendukung jeda/lanjut/batal, jeda otomatis bila Template berhenti disetujui, dan kirim ulang penerima gagal sementara. Detail Kampanye menampilkan progres realtime.

### Acceptance criteria

_Selesai dibangun dan teruji (migrasi 0020–0021, ADR 0006; 14 test unit baru, 14 test database baru, 19 cek uji browser dengan Kirimdev tiruan). Pengiriman sungguhan menunggu API key Kirimdev, event `message.sent` di langganan webhook, dan Supabase Cron yang memanggil `/api/jobs/run` (lihat `docs/kebutuhan-dari-atasan.md`)._

- [x] **Syarat mulai:** bentuk respons `POST /v1/{phone_number_id}/messages` (ada `wamid` atau tidak) dipastikan dari OpenAPI Kirimdev dan dicatat; bila tidak ada `wamid`, strategi pencocokan status diputuskan dulu (ADR baru bila perlu) _(ADR 0006: respons kirim berisi ID Kirimdev `msg_…`; wamid datang lewat `message.sent` atau `message.status`, keduanya dicocokkan)_
- [x] Jadwal disimpan UTC, diinput/ditampilkan WIB; Kampanye terjadwal mulai otomatis; Kampanye terjadwal bisa dibatalkan sebelum mulai
- [x] Penerima dibekukan saat mulai; Kontak yang Berhenti Berlangganan sebelum gilirannya → `skipped` (test)
- [x] Laju tidak melebihi `send_rate_per_minute` walau dua runner berjalan bersamaan (test dengan Clock palsu)
- [x] Paling banyak satu kiriman per penerima: kunci dibuat sebelum request, dipakai ulang saat retry; runner terhenti di tengah batch tidak menggandakan kiriman (test)
- [x] Penanganan error (test per kasus): 429 → `Retry-After` × 1,0–1,25; `130429` → retry backoff; `quota_exceeded` → gagal sementara; `marketing_opted_out` → gagal + Kontak Berhenti Berlangganan; nomor tidak terdaftar & `template_param_*` → gagal permanen; `template_not_found` → Kampanye dijeda otomatis + alasan _(semua kode di test unit `classifySendFailure`; alur 131056, nomor tidak terdaftar, opt-out, `quota_exceeded`, `template_paused` juga di test database)_
- [x] Jeda menghentikan batch berikutnya; lanjut meneruskan dari `pending`; batal → sisa `skipped`
- [x] Template, variabel, dan Filter Audiens terkunci setelah mulai (test)
- [x] Progres realtime: antre, terkirim, diterima, dibaca, gagal, dibalas
- [x] Daftar gagal dengan alasan, filter, dan unduhan
- [x] "Kirim ulang yang gagal sementara" hanya mengantrikan `failed` + `retryable`, dengan kunci baru
- [x] Kampanye selesai otomatis; statistik akhir disimpan di `campaigns.stats`
- [x] Pesan Kampanye tersimpan di Percakapan Kontak sebagai `outbound` / `campaign`

---

## Phase 11: Knowledge Base & Uji AI

**User stories:** 97, 98, 99, 100, 101, 102

### What to build

Knowledge Base (deskripsi Program Studi, FAQ per kategori, catatan) dan pengaturan AI (Gaya Bahasa AI, model, Link Pendaftaran, ambang, Kata Kunci Berhenti, saklar balasan otomatis). Halaman uji coba menjalankan pipeline AI yang sama dengan produksi tanpa mengirim WhatsApp.

### Acceptance criteria

_Selesai dibangun dan teruji (migrasi 0022; 22 test unit baru, 6 test database baru, 24 cek uji browser dengan OpenRouter tiruan). `faqs`, `knowledge_notes`, `ai_runs` disimpan di schema `sistem` bersama `ai_settings` (dibuat Fase 9). Menu: Knowledge Base (tab Program Studi, FAQ, Catatan), Pengaturan AI, Uji coba AI. AI sungguhan menunggu API key OpenRouter dan pilihan model (lihat `docs/kebutuhan-dari-atasan.md`)._

- [x] Tabel `faqs`, `knowledge_notes`, `ai_settings` (satu baris default), `ai_runs`
- [x] CRUD FAQ & catatan dengan status aktif; item nonaktif tidak masuk konteks AI (test)
- [x] Link Pendaftaran divalidasi sebagai URL `https://`
- [x] Adaptor OpenRouter (implementasi sungguhan): timeout 20 detik, 2 retry untuk 429/5xx/timeout, 401/402 tidak di-retry
- [x] Penyusun konteks teruji: instruksi sistem tetap, Gaya Bahasa AI, Knowledge Base aktif, Brief Kampanye, data Kontak, riwayat terbatas; pesan Kontak selalu sebagai pesan `user`
- [x] Validasi output JSON (`reply`, `intent`, `confidence`, `needs_handover`, `handover_reason`); tidak valid → `error`
- [x] Mesin keputusan teruji per intent: `registration_interest` (link disisipkan sistem; kosong → alihkan), `human_request` / `complaint` / `personal_data` / `needs_handover` / confidence < ambang → alihkan, `opt_out` → Berhenti Berlangganan, lainnya → balas _(kalimat yang memuat link buatan AI dibuang; urutan: opt_out → minta staf/keluhan/data pribadi → needs_handover → ragu → Minat Mendaftar → balas)_
- [x] Uji coba: pilih "sebagai Kontak" dan "konteks Kampanye"; tampilkan balasan, intent, confidence, keputusan, token, biaya; tidak mengirim WhatsApp; `ai_runs.is_playground = true`
- [x] Token & biaya dicatat dari field `usage` respons

---

## Phase 12: Balasan AI Otomatis

**User stories:** 65, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86

### What to build

Pesan masuk pada Percakapan Mode AI menjadwalkan job `ai_reply` dengan debounce. Job menentukan Atribusi Kampanye, memanggil pipeline AI dari Fase 11, lalu membalas bila Jendela Layanan terbuka atau melakukan Pengalihan ke Staf dengan pemberitahuan sopan.

### Acceptance criteria

_Selesai dibangun dan teruji (migrasi 0026; 3 test unit baru, 14 test database end-to-end dengan OpenRouter & Kirimdev palsu). Aktif setelah API key OpenRouter dan Kirimdev terpasang, cron runner berjalan, lalu "Balas otomatis" dinyalakan di Pengaturan AI._

- [x] Atribusi Kampanye (test): Kampanye terakhir dengan status sent/delivered/read dalam `attribution_days`; `replied_at` hanya pada balasan pertama _(Kampanye itu masuk konteks AI; yang lewat masa atribusi tidak)_
- [x] Debounce (test): beberapa pesan dalam `debounce_seconds` → satu panggilan AI berisi semuanya; satu job aktif per Percakapan _(pesan yang datang saat AI bekerja dijawab di giliran berikutnya)_
- [x] AI tidak dipanggil bila balasan otomatis mati, Percakapan ditangani staf, atau pesan berupa Kata Kunci Berhenti
- [x] Jendela Layanan dicek tepat sebelum kirim; tertutup → Pengalihan ke Staf dengan alasan jendela tertutup
- [x] Balasan AI dengan `Idempotency-Key` disimpan lebih dulu; retry job tidak menggandakan balasan (test)
- [x] Pengalihan ke Staf: Mode AI dimatikan, alasan terisi, satu pemberitahuan sopan bila jendela terbuka, muncul di antrian inbox
- [x] OpenRouter gagal setelah retry / output tidak valid → Pengalihan ke Staf alasan "error AI"
- [x] Pesan non-teks → minta Kontak menulis pertanyaan; berulang atau dokumen → Pengalihan ke Staf
- [x] Skenario keamanan dengan OpenRouter palsu (test): Kontak menyuruh AI mengabaikan aturan, menanyakan data Kontak lain, menanyakan status pembayaran pribadi → tidak ada data Kontak lain di konteks yang dikirim, dan intent `personal_data` dialihkan
- [x] Kontak Belum Dikenal: konteks tidak menyebut jenis Kontak (test)
- [x] Setiap panggilan tercatat di `ai_runs`
- [x] Test end-to-end dengan adaptor palsu: webhook pesan masuk → job → AI → balasan terkirim & tersimpan; dan skenario Pengalihan ke Staf

---

## Phase 13: Dashboard & Pemantauan

**User stories:** 103, 104, 105, 106, 107

### What to build

`/dashboard` (versi Admin dan versi ringkas Staf CS) dan `/settings/integrations` (status koneksi, log webhook, proses ulang event gagal, peringatan gangguan).

### Acceptance criteria

_Selesai dibangun dan teruji (migrasi 0027; test unit periode WIB, tingkat balasan, peringatan, uji key OpenRouter; 6 test database dengan data contoh). Halaman: `/dashboard` (Admin & Staf CS) dan `/settings/integrations` (menu Integrasi, Admin)._

- [x] Admin: Kampanye aktif, terkirim & gagal per periode, tingkat balasan per Kampanye, jumlah Minat Mendaftar, Percakapan menunggu staf, biaya AI bulan berjalan (WIB)
- [x] Angka dashboard teruji terhadap data contoh
- [x] Staf CS: antrian menunggu & Percakapan miliknya, tanpa biaya dan statistik Kampanye
- [x] Integrasi: uji API key Kirimdev & OpenRouter, waktu webhook terakhir, event gagal 24 jam, heartbeat runner terakhir
- [x] Peringatan bila tidak ada webhook dalam ambang waktu yang diatur, atau runner tidak berjalan > 2 menit
- [x] Log event webhook bisa difilter per status; event gagal bisa diproses ulang

---

## Phase 14: Produksi di Vercel & Persiapan VPS

**User stories:** semua (kesiapan produksi)

### What to build

Aplikasi siap produksi di Vercel dengan Supabase produksi, langganan webhook Kirimdev, dan Supabase Cron. Disiapkan juga panduan dan konfigurasi pindah ke VPS UNISA (Node + PM2 + Nginx + Let's Encrypt), tanpa Docker.

### Acceptance criteria

- [ ] Environment variables produksi diatur di Vercel; `.env.example` lengkap; tidak ada secret di repo
- [ ] `GET /api/health` memeriksa koneksi database dan heartbeat runner
- [ ] Batas ukuran body endpoint webhook diterapkan
- [ ] Konfigurasi PM2 (proses web `next start` + proses pemicu runner) dan contoh konfigurasi Nginx + Certbot tersedia di repo
- [ ] Panduan pindah ke VPS memuat langkah mematikan Supabase Cron agar runner tidak dipicu dua sumber
- [ ] README: setup lokal tanpa Docker, project Supabase test, migrasi, membuat langganan webhook Kirimdev, deploy Vercel, deploy VPS
- [ ] Uji asap di produksi: login, Kirim Uji ke nomor internal, balasan diterima dan dibalas AI, Pengalihan ke Staf muncul di inbox
