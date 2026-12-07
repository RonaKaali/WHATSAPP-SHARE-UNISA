# Skema Database — UNISA WhatsApp Hub

Sumber kebenaran skema adalah berkas migrasi di `supabase/migrations/` (diterapkan berurutan).
Dokumen ini merangkumnya. Istilah mengikuti [GLOSSARY.md](../GLOSSARY.md).

Status: sampai **Fase 13** (migrasi `0001`–`0027`).

## Schema per bidang

Sejak migrasi `0016`–`0017` (1 Desember 2026), tabel dan fungsi dikelompokkan per bidang. `public` hanya
berisi fungsi bawaan Supabase.

| Schema | Isi | Dibuka ke API |
|---|---|---|
| `pengguna` | `profiles`, fungsi `staff_names` | Ya |
| `kontak` | `contacts`, `contact_labels`, `labels`, `consent_events`, `study_programs`; fungsi `search_contacts`, `import_contacts`, `delete_contact_permanently` | Ya |
| `pesan` | `whatsapp_accounts`, `conversations`, `messages`, `templates`, `template_drafts`; fungsi Inbox, webhook pesan, sinkron Template, Kata Kunci Berhenti | Ya |
| `kampanye` | `campaigns`, `campaign_recipients`; fungsi susun, kirim, kontrol, dan pantau Kampanye | Ya |
| `sistem` | `jobs`, `webhook_events`, `runner_heartbeats`, `audit_log`, `ai_settings`, `rate_buckets`, `faqs`, `knowledge_notes`, `ai_runs`, `_migrations`; fungsi `claim_jobs`, `record_webhook_event`, `take_send_tokens` | Ya (hanya `service_role` dan Admin yang punya akses) |
| `private` | Fungsi pembantu RLS dan trigger | Tidak |

"Dibuka ke API" berarti schema terdaftar di **Exposed schemas** (Supabase → Data API) agar aplikasi bisa
memakainya. Siapa boleh membaca atau mengubah baris tetap ditentukan grant dan RLS; pengunjung tanpa login
(`anon`) tidak punya akses ke schema mana pun di atas.

Aturan untuk kode aplikasi:
- Selalu sebut schema: `supabase.schema("kontak").from("contacts")`, `supabase.schema("pesan").rpc("claim_conversation", …)`.
- **Jangan menggabung (embed) tabel dari schema berbeda dalam satu `select`.** Baca terpisah lalu gabung di
  kode (contoh: daftar Inbox membaca `pesan.conversations` lalu `kontak.contacts`). Embed di dalam satu schema
  tetap boleh (mis. `kontak.contacts` → `study_programs`).
- Tabel baru: tulis grant untuk `authenticated` dan policy RLS secara eksplisit; `service_role` mendapat akses
  otomatis lewat default privileges di `0016`.

## Relasi

```mermaid
erDiagram
    auth_users ||--|| profiles : "punya"
    profiles ||--o{ audit_log : "pelaku"
    profiles ||--o{ consent_events : "pencatat"
    study_programs ||--o{ contacts : "Program Studi"
    contacts ||--o{ contact_labels : ""
    labels ||--o{ contact_labels : ""
    contacts ||--o{ consent_events : "riwayat Persetujuan"
    contacts ||--o{ conversations : "Percakapan"
    whatsapp_accounts ||--o{ conversations : "nomor UNISA"
    conversations ||--o{ messages : ""
    profiles ||--o{ conversations : "ditugaskan"

    profiles {
        uuid id PK "= auth.users.id"
        text name
        text email "disalin dari auth.users"
        text role "admin | cs"
        boolean is_active
    }
    audit_log {
        bigint id PK
        uuid actor_id
        text action
        text entity_type
        uuid entity_id
        text note
    }
    study_programs {
        uuid id PK
        text name "unik per jenjang"
        text level "D3 | D4 | S1 | S2 | S3 | Profesi"
        text faculty
        text ai_description "untuk Knowledge Base"
        boolean is_active
    }
    contacts {
        uuid id PK
        text phone_e164 UK "+628…"
        text name
        text contact_type "calon_mahasiswa | mahasiswa_baru | unknown"
        uuid study_program_id FK
        smallint cohort_year "Angkatan"
        text source "manual | import | inbound"
        text consent_status "opted_in | opted_out | unknown"
        timestamptz consent_at
        text consent_source
        timestamptz last_inbound_at
    }
    labels {
        uuid id PK
        text name "unik"
    }
    contact_labels {
        uuid contact_id PK,FK
        uuid label_id PK,FK
    }
    consent_events {
        bigint id PK
        uuid contact_id FK
        text status
        text previous_status
        timestamptz consent_at
        text source
        uuid recorded_by FK "null = sistem"
        text recorded_by_name "nama saat dicatat, atau Sistem"
    }
    whatsapp_accounts {
        uuid id PK
        text phone_number_id UK "dari Kirimdev"
        text display_number
    }
    conversations {
        uuid id PK
        uuid contact_id FK "unik bersama whatsapp_account_id"
        text mode "ai | human"
        text status "open | resolved"
        timestamptz last_message_at
    }
    messages {
        uuid id PK
        uuid conversation_id FK
        text direction "inbound | outbound"
        text sender "contact | ai | staff | campaign"
        text type "text, image, ..."
        text wamid UK
        timestamptz provider_timestamp
    }
    webhook_events {
        bigint id PK
        text event_id UK "kunci anti-duplikat"
        text status "received | processed | failed | ignored"
    }
    jobs {
        bigint id PK
        text type
        text status "pending | running | done | failed"
        timestamptz run_at
        int attempts "maks. max_attempts"
        timestamptz locked_until
    }
```

## Hak akses (Row Level Security)

Semua tabel memakai RLS. Pengunjung yang belum login (`anon`) tidak punya akses ke tabel mana pun.
"Pengguna aktif" berarti profilnya `is_active = true`; akun yang dinonaktifkan langsung kehilangan akses.

| Tabel | Admin | Staf CS | Catatan |
|---|---|---|---|
| `profiles` | baca semua, ubah nama/peran/status | baca profil sendiri | Tidak bisa mengubah peran/status sendiri; selalu ada ≥1 Admin aktif |
| `audit_log` | baca | — | Hanya diisi trigger |
| `study_programs` | baca, tambah, ubah | baca | Tidak dihapus, hanya dinonaktifkan |
| `labels` | baca, tambah, ubah, hapus | baca | |
| `contacts` | baca, tambah, ubah | baca, tambah, ubah | Belum ada yang bisa menghapus (fase Penghapusan Data Kontak) |
| `contact_labels` | baca, tempel, lepas | baca, tempel, lepas | |
| `consent_events` | baca | baca | Hanya diisi trigger, tidak bisa diubah/dihapus |
| `whatsapp_accounts` | baca | baca | Ditambah lewat SQL (docs/setup-kirimdev.md) |
| `conversations`, `messages` | baca | baca | Ditulis sistem (webhook & job runner); balasan staf di fase Inbox Staf |
| `templates` | baca | baca | Diisi sinkron Template (service role) |
| `webhook_events`, `jobs`, `runner_heartbeats` | — | — | Hanya service role |

Kolom `contacts.source` dan `contacts.last_inbound_at` hanya diisi sistem (service role: impor, webhook).

## Aturan bisnis di database

Aturan ini dijaga trigger/constraint, jadi berlaku walau tampilan aplikasi diakali.

**Kontak**
- `phone_e164` wajib format E.164 seluler Indonesia (`^\+628[0-9]{8,11}$`) dan unik. Aplikasi menormalkan
  input lebih dulu (`src/domain/phone.ts`), jadi `0812…`, `62812…`, `+62 812…`, `812…` jadi satu nomor yang sama.
- Angkatan antara 2000 dan 2100 (form membatasi lebih ketat: sampai dua tahun setelah tahun ini).
- Program Studi nonaktif tidak bisa dipilih untuk Kontak baru atau dipindahkan ke Kontak lain, tetapi
  tetap melekat di Kontak lama.

**Inbox** (Fase 7)
- `conversations.unanswered_since`: waktu pesan masuk pertama yang belum dibalas (urutan antrian Menunggu staf).
- Staf CS dinonaktifkan → semua Percakapan yang dipegangnya kembali ke antrian (trigger
  `release_conversations_of_inactive_user`).
- `messages.idempotency_key` unik; balasan selalu disimpan lebih dulu sebelum dikirim, jadi retry tidak mengirim dua kali.

**Kampanye** (Fase 9)
- `ai_settings`: satu baris pengaturan (Kata Kunci Berhenti, teks konfirmasi, batas harian, laju kirim, dll.).
  Semua pengguna aktif membaca; hanya Admin mengubah.
- `campaigns`: hanya Admin (baca/buat/ubah); hanya draft yang bisa dihapus; status hanya diubah sistem.
  Setelah status bukan `draft`/`scheduled`, jenis, Template, `variable_mapping`, dan `audience_filter` tidak bisa
  diubah (trigger `guard_campaign_change`, `P0001`).
- `campaign_recipients`: unik per (campaign, contact); ikut terhapus saat Kontak dihapus permanen.
- Kata Kunci Berhenti: pesan utuh, tanpa beda huruf besar/kecil dan spasi tepi. "stop dulu ya" bukan kata kunci.

**Kirim Kampanye** (Fase 10, ADR 0006)
- Saat mulai, penerima dibekukan ke `campaign_recipients` (isian variabel sudah jadi, `idempotency_key` sendiri).
  Kontak yang ditambahkan setelahnya tidak ikut.
- Alur status penerima: `pending` → `queued` (diambil runner) → `sent` → `delivered` → `read`, atau `failed` /
  `skipped`. `queued` yang tertinggal lebih dari 5 menit diambil lagi dengan kunci yang sama (tidak terkirim dua kali).
  Kontak yang Berhenti Berlangganan sebelum gilirannya → `skipped`.
- Laju per nomor WhatsApp dijaga token bucket `sistem.rate_buckets` (kapasitas = laju/6, isi ulang laju/60 per
  detik, mulai kosong). Baris dikunci saat diambil, jadi dua runner bersamaan tetap tidak melebihi laju.
- Pesan Kampanye tersimpan di Percakapan sebagai `outbound` / `sender = campaign`.
- `messages.provider_message_id` dan `campaign_recipients.provider_message_id`: ID Kirimdev (`msg_…`, unik).
  Status dicocokkan lewat `wamid` atau ID Kirimdev; event `message.sent` mengisi `wamid` dan memproses ulang
  status yang sempat diabaikan.
- Kirim ulang yang gagal sementara: hanya `failed` + `retryable`, dengan `idempotency_key` baru.
- `campaigns.stats` disimpan saat selesai/dibatalkan (tiap angka tidak pernah turun, termasuk setelah Kontak
  dihapus permanen); selama berjalan, angka dihitung langsung (`campaign_progress`).
- Balasan Kontak dalam `attribution_days` setelah pesan Kampanye mengisi `replied_at` dan
  `conversations.attributed_campaign_id` (Atribusi Kampanye).

**Knowledge Base & AI** (Fase 11)
- `faqs` (kategori: pmb, biaya, beasiswa, daftar_ulang, orientasi, umum) dan `knowledge_notes`: hanya Admin
  (baca/tulis). Hanya item `is_active` yang masuk konteks AI; begitu juga Program Studi aktif beserta
  `ai_description`.
- `ai_runs`: satu baris per panggilan AI (model, token, biaya dari `usage.cost` OpenRouter, durasi, intent,
  keyakinan, hasil `replied`/`handover`/`opt_out`/`error`, alasan Pengalihan, `is_playground`). Tanpa isi pesan
  atau data Kontak. Ditulis hanya oleh sistem; Admin membaca.
- Balasan AI Otomatis (Fase 12): pesan AI tersimpan sebagai `outbound` / `sender = ai` (konfirmasi Berhenti
  Berlangganan `sender = system`) dengan jenisnya di `raw->>'ai_kind'` (`reply`, `non_text_prompt`,
  `handover_notice`, `opt_out_confirmation`). Pesan yang dijawab: pesan masuk sejak `unanswered_since`.
- `ai_settings.registration_url` wajib `https://`; `model` berformat ID OpenRouter (mis. `openai/gpt-4o-mini`).

**Draf Template** (`pesan.template_drafts`, migrasi 0023–0024)
- Draf Template yang disimpan di aplikasi. Saat sinkron Template, draf `draft`/`failed` diajukan ke Kirimdev
  (`POST /{phone_number_id}/templates`) untuk nomor pertama: berhasil atau 409 `template_already_exists` →
  `submitted` + nomor WhatsApp-nya; ditolak → `failed` + `submit_error` (dicoba lagi sinkron berikutnya);
  melanggar aturan Meta (variabel di awal/akhir, berdampingan, tidak berurutan, contoh kurang) → `failed`
  tanpa dikirim. Template yang diajukan masuk ke `pesan.templates` lewat sinkron biasa, jadi draf tidak pernah
  bisa dipakai Kampanye sebelum disetujui Meta.
- Hanya Admin yang membaca; ditulis oleh sistem. Draf yang sudah diajukan tidak bisa dihapus.

**Persetujuan** (`guard_contact_change`, `record_consent_event`)
- `opted_in` (Setuju) wajib punya `consent_at` dan `consent_source`.
- `opted_out` (Berhenti Berlangganan) wajib bertanggal; bila kosong, diisi waktu sekarang.
- `unknown` (Belum ada data) tidak boleh punya tanggal/sumber.
- Tanggal Persetujuan tidak boleh di masa depan.
- Hanya Admin yang bisa mencatat Setuju.
- Dari Berhenti Berlangganan, hanya Admin yang bisa mengubah, dan hanya ke Setuju (dengan tanggal + sumber).
- Setiap perubahan status/tanggal/sumber menambah satu baris `consent_events` berisi status lama, status
  baru, sumber, dan pencatatnya (ID dan nama saat itu; "Sistem" bila tanpa pengguna login).
  Perubahan kolom lain tidak menambah riwayat.
- Sistem (service role, tanpa pengguna login) diperlakukan seperti Admin; dipakai untuk impor dan
  Kata Kunci Berhenti dari webhook.

## Fungsi

| Fungsi | Untuk | Keamanan |
|---|---|---|
| `kontak.search_contacts(...)` | Cari (nama/nomor) + filter (jenis, Program Studi, Angkatan, label, Persetujuan) + paginasi; mengembalikan `total_count` | `security invoker` (RLS berlaku), hanya `authenticated` |
| `kontak.import_contacts(p_rows, p_update_existing)` | Impor Kontak (Fase 4): semua baris dalam satu transaksi; nomor yang sudah ada dilewati atau diperbarui; label baru dibuat; sumber `import`; Persetujuan tercatat lewat trigger | `security definer` (agar bisa mengisi `source`), tetapi menolak selain Admin aktif (`42501`); maks. 5000 baris |
| `sistem.record_webhook_event(...)` | Simpan event webhook sekali (kunci `event_id`) dan buat job `process_webhook_event` | Hanya `service_role` |
| `sistem.claim_jobs(p_limit, p_lock_seconds, p_types, p_now)` | Ambil & kunci job siap (`FOR UPDATE SKIP LOCKED`, `locked_until`); job `running` yang kuncinya kedaluwarsa diambil lagi | Hanya `service_role` |
| `pesan.ingest_inbound_message(...)` | Pesan masuk: Kontak (Belum Dikenal bila baru, sumber `inbound`), Percakapan, pesan (`wamid` unik), `last_inbound_at` tidak mundur | Hanya `service_role` |
| `pesan.apply_template_sync(p_account_id, p_templates, p_synced_at)` | Fase 6: simpan hasil sinkron satu nomor dalam satu transaksi; Template yang hilang ditandai `available = false` (tidak dihapus) | Hanya `service_role` |
| `kontak.delete_contact_permanently(p_contact_id, p_confirm_phone)` | Fase 8: hapus permanen Kontak (+ Percakapan, pesan, label, riwayat Persetujuan lewat cascade) dan event webhook yang memuat nomornya; `audit_log` `contact_deleted` tanpa nomor/nama | `security definer`, menolak selain Admin (`42501`); nomor konfirmasi wajib sama (`22023`) |
| `pesan.claim_conversation(id)` | Fase 7: Ambil Percakapan secara atomik (hanya bila belum dipegang); mode jadi `human` | Pengguna aktif; gagal `P0001` "sudah diambil" |
| `pesan.handover_to_staff(id, reason)` | Fase 7: Admin mengalihkan Percakapan ke antrian staf dengan alasan | Hanya Admin (`42501`) |
| `pesan.resolve_conversation(id)`, `pesan.return_to_ai(id)` | Fase 7: Selesaikan / Kembalikan ke Mode AI | Pemegang Percakapan atau Admin |
| `pesan.queue_outbound_message(id, type, body, payload)` | Fase 7: simpan balasan staf `pending` + `idempotency_key` sebelum dikirim; teks ditolak bila Jendela Layanan tertutup; `unanswered_since` dikosongkan | Pemegang Percakapan atau Admin |
| `pesan.prepare_resend(message_id)` | Fase 7: pesan gagal kembali `pending` dengan kunci baru (Kirim ulang) | Pemegang Percakapan atau Admin |
| `pesan.apply_message_status(wamid, status, error_code)` | Fase 7: status pesan per `wamid` sebagai state machine (pending < sent < delivered < read; tidak mundur). Fase 10: juga cocok lewat ID Kirimdev, dan memperbarui penerima Kampanye | Hanya `service_role` |
| `pengguna.staff_names(ids)` | Fase 7: nama tampilan staf untuk "Dipegang …" dan pengirim balasan (Staf CS tidak bisa membaca profil staf lain) | `security definer`, hanya pengguna aktif; tanpa email/peran |
| `kampanye.campaign_audience_preview(kind, filter, sample_limit)` | Fase 9: jumlah Kontak cocok, penerima, dikecualikan per alasan (Berhenti Berlangganan / Belum ada Persetujuan), dan Kontak contoh. Filter: AND antar kriteria, OR di dalam kriteria | `security invoker`, hanya Admin (`42501`) |
| `private.audience_contacts(filter)`, `private.campaign_exclusion(kind, consent)` | Fase 9: evaluasi Filter Audiens & aturan Persetujuan (dipakai ulang saat penerima dibekukan di Fase 10) | Skema `private` |
| `pesan.apply_stop_keyword(wamid)` | Fase 9: Kata Kunci Berhenti → `opted_out` (sumber "Kata Kunci Berhenti", tercatat di `consent_events`) + satu konfirmasi (`sender = system`) diantrikan lewat job `send_message`; aman dipanggil ulang | Hanya `service_role` |
| `kampanye.start_campaign(id, scheduled_at)` | Fase 10: kirim sekarang (bekukan penerima, job `send_campaign_batch`) atau jadwalkan (> 1 menit, ≤ 90 hari; job `start_campaign`) | `security definer`, hanya Admin (`42501`) |
| `kampanye.pause_campaign`, `resume_campaign`, `cancel_campaign`, `unschedule_campaign`, `retry_failed_recipients` | Fase 10: kontrol Admin; batal → sisa penerima `skipped`; batalkan jadwal → kembali draft | `security definer`, hanya Admin |
| `kampanye.campaign_progress(id)` | Fase 10: hitungan penerima terkini | Hanya Admin |
| `kampanye.contact_campaigns(contact_id)` | Fase 10: Kampanye yang pernah dikirim ke Kontak (profil di Inbox) | `security definer`, pengguna aktif |
| `kampanye.begin_scheduled_campaign`, `claim_recipients`, `record_recipient_sent`, `record_recipient_failed`, `release_recipients`, `pause_campaign_system`, `finish_campaign_if_done` | Fase 10: langkah runner pengiriman | Hanya `service_role` |
| `sistem.take_send_tokens(account, wanted, rate, now)` | Fase 10: ambil token laju → `{granted, wait_seconds}` | Hanya `service_role` |
| `pesan.link_provider_message(provider_id, wamid)`, `pesan.attribute_reply(conversation_id, at)` | Fase 10: event `message.sent`; Atribusi Kampanye | Hanya `service_role` |
| `sistem.dashboard_admin(from, month_start, stuck_before)` | Fase 13: angka Dashboard Admin dalam satu panggilan (Kampanye aktif, terkirim/gagal per periode, tingkat balasan 8 Kampanye terakhir, Minat Mendaftar, menunggu staf, biaya AI bulan berjalan) | Admin (SECURITY DEFINER, cek `is_admin`) |
| `sistem.integration_health()`, `sistem.list_webhook_events(status, before, limit)`, `sistem.reprocess_webhook_event(id)` | Fase 13: status integrasi (webhook terakhir, event gagal 24 jam, heartbeat runner, ambang `ai_settings.webhook_alert_hours`), log event tanpa payload, proses ulang event Gagal/Diabaikan (job `process_webhook_event`, dedupe `reprocess_webhook_event:<id>`) | Admin |
| `pesan.schedule_ai_reply(conversation_id, now)` | Fase 12: jadwalkan/geser job `ai_reply` (debounce `debounce_seconds`, `dedupe_key` satu job aktif per Percakapan) bila balasan otomatis menyala, Mode AI, belum dipegang staf, dan ada pesan belum dibalas | Hanya `service_role` |
| `pesan.apply_ai_outcome(conversation_id, cutoff, action, text, reason, kind, now)` | Fase 12: simpan hasil giliran AI secara atomik (cek ulang Mode AI dan Jendela Layanan; tertutup → Pengalihan ke Staf). `reply` → pesan `ai` `pending` + Idempotency-Key; `handover` → Mode AI mati, alasan, satu pemberitahuan; `opt_out` → Berhenti Berlangganan + konfirmasi. Mengembalikan `next_unanswered` bila ada pesan Kontak setelah `cutoff` | Hanya `service_role` |
| `private.is_admin()`, `private.is_active_user()` | Dipakai policy RLS | Skema `private` tidak diekspos API |
| `private.guard_profile_change()`, `private.audit_profile_change()` | Aturan & audit peran pengguna | Trigger saja |
| `private.guard_contact_change()`, `private.record_consent_event()` | Aturan & riwayat Persetujuan | Trigger saja |

Pencarian nomor hanya aktif bila kata kunci berbentuk nomor (minimal 4 digit); `0812…` dicari sebagai `62812…`.
Tanda `%` dan `_` di kata kunci diperlakukan sebagai huruf biasa.

## Tipe TypeScript

`src/lib/supabase/database.types.ts` dihasilkan dari skema ini dan dipakai semua klien Supabase.
Buat ulang setiap kali ada migrasi baru — lihat README bagian "Tipe database".
