# Pesan keluar dicocokkan dengan ID Kirimdev, lalu wamid dari event `message.sent`

Status 1 Desember 2026. Syarat mulai Fase 10.

## Konteks

Status pengiriman (terkirim, diterima, dibaca, gagal) datang lewat event `message.status`, yang meneruskan
format Meta apa adanya: `statuses[].id` berisi **wamid** (untuk gagal sebelum sampai Meta: ID Kirimdev
`msg_…`). Respons `POST /v1/{phone_number_id}/messages` (`SendMessageResponse`) wajib berisi `data.id`
(ID Kirimdev `msg_…`) dan `data.status`; field `data.message_id` ada di skema tetapi tidak dijelaskan, jadi
tidak bisa diandalkan sebagai wamid. Event Kirimdev `message.sent` (`X-Kirim-Source: kirim`) terbit saat Meta
mengembalikan wamid dan memuat keduanya: `data.message.id` (`msg_…`) dan `data.message.provider_id` (wamid).

Sumber: `https://api.kirimdev.com/v1/openapi.json` (skema `Message`, `SendMessageResponse`) dan katalog event
Kirimdev (`message.sent`, `message.status`).

## Keputusan

- Setiap pesan keluar (balasan staf, konfirmasi Berhenti Berlangganan, pesan Kampanye) menyimpan
  `provider_message_id` = `data.id`. `wamid` diisi dari `data.message_id` hanya bila nilainya diawali `wamid.`.
- Langganan webhook wajib menyertakan `message.sent`. Event ini mengisi `wamid` berdasarkan
  `provider_message_id`, lalu memproses ulang event `message.status` untuk wamid itu yang sempat datang lebih
  dulu dan ditandai `ignored`.
- `message.status` dicocokkan ke pesan dan Penerima Kampanye lewat `wamid` **atau** `provider_message_id`.
- Batas laju: dokumentasi tidak menyebut `Retry-After`; bila tidak ada, jeda 60 detik × 1,0–1,25.
  `Idempotency-Key` diingat Kirimdev 24 jam: kirim ulang dengan kunci yang sama dalam 24 jam mengembalikan
  respons pertama, jadi runner yang berhenti di tengah batch tidak menggandakan kiriman.

## Konsekuensi

- Tanpa event `message.sent`, status pesan yang `data.message_id`-nya kosong tidak akan pernah cocok.
  Perintah langganan di `docs/setup-kirimdev.md` sudah memuatnya.
- Kode error di dokumentasi Kirimdev berbeda dari rencana awal (`130429`, `quota_exceeded`,
  `template_param_*` tidak tercantum). Pemetaan memakai kode yang terdokumentasi dan menerima kode rencana
  sebagai alias; lihat `src/domain/campaign-send.ts`.
