# Menghubungkan Kirimdev (Fase 5)

Agar pesan WhatsApp yang masuk ke nomor UNISA tampil di **Inbox**. Butuh: akun Kirimdev dengan nomor
WhatsApp UNISA sudah terhubung, dan akses Admin ke Vercel dan Supabase.

Alur: Kirimdev → `POST /api/webhooks/kirimdev` (diverifikasi, disimpan, dijadwalkan) → Supabase Cron
memicu `POST /api/jobs/run` tiap 10 detik → job runner menyimpan Kontak, Percakapan, dan pesan.

## 1. Buat secret job runner

Di terminal laptop:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Simpan hasilnya sebagai `JOB_RUNNER_SECRET`. Jangan kirim ke chat atau commit ke Git.

## 2. Daftarkan nomor WhatsApp UNISA

Ambil `phone_number_id` nomor UNISA dari dashboard Kirimdev, lalu di Supabase → SQL Editor:

```sql
insert into pesan.whatsapp_accounts (phone_number_id, display_number, name)
values ('PHONE_NUMBER_ID_DARI_KIRIMDEV', '+62 …', 'WhatsApp PMB UNISA');
```

Pesan untuk nomor yang belum terdaftar disimpan tetapi ditandai `ignored`.

## 3. Buat langganan webhook di Kirimdev

```bash
curl -X POST https://api.kirimdev.com/v1/webhook_subscriptions \
  -H "Authorization: Bearer $KIRIM_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://whatsapp-share-unisa.vercel.app/api/webhooks/kirimdev",
    "events": ["message.received", "message.status", "message.sent"],
    "description": "UNISA WhatsApp Hub produksi"
  }'
```

Respons berisi `initial_secret`. **Hanya ditampilkan sekali**: salin sebagai `KIRIMDEV_WEBHOOK_SECRETS`.
Saat rotasi, isi beberapa secret dipisah koma (lama dan baru) sampai rotasi selesai.

## 4. Isi environment variable di Vercel

Vercel → Project → Settings → Environment Variables (Production), lalu **Redeploy**:

| Nama | Nilai |
|---|---|
| `KIRIMDEV_WEBHOOK_SECRETS` | `initial_secret` dari langkah 3 |
| `JOB_RUNNER_SECRET` | hasil langkah 1 (minimal 32 karakter) |
| `KIRIMDEV_API_KEY` | API key Kirimdev (`kdv_live_…`), untuk sinkron Template dan mengirim pesan |

Tanpa `KIRIMDEV_WEBHOOK_SECRETS`, webhook membalas 503 dan Kirimdev mengirim ulang nanti.
Tanpa `JOB_RUNNER_SECRET`, `/api/jobs/run` menolak semua permintaan.

## 5. Aktifkan Supabase Cron

Buka `supabase/setup/job-runner-cron.sql`, ganti `GANTI_DENGAN_JOB_RUNNER_SECRET` dengan nilai langkah 1,
lalu jalankan isinya di Supabase → SQL Editor.

## 6. Uji

**Template:** buka menu **Template** → **Sinkron sekarang**. Draf Template di aplikasi diajukan ke Meta lebih dulu, lalu semua Template diambil dari Kirimdev. Template yang sudah disetujui Meta tampil dengan status "Bisa dipakai"; yang baru diajukan berstatus "Menunggu persetujuan". Setelah itu sinkron berjalan otomatis tiap jam (menit ke-7) dan ikut mengajukan draf baru.

**Pesan masuk:**

Kirim pesan WhatsApp ke nomor UNISA dari HP lain. Dalam ±10 detik pesan muncul di **Inbox**.

Bila tidak muncul, periksa di SQL Editor:

```sql
select event_type, status, error, received_at from sistem.webhook_events order by received_at desc limit 10;
select type, status, attempts, last_error from sistem.jobs order by id desc limit 10;
select * from cron.job_run_details order by start_time desc limit 5;
```

- Tidak ada baris di `webhook_events`: langganan webhook atau `KIRIMDEV_WEBHOOK_SECRETS` salah.
- Event `received` terus: cron belum jalan atau `JOB_RUNNER_SECRET` berbeda antara Vercel dan Vault.
- Event `ignored` dengan pesan "belum terdaftar": ulangi langkah 2.
