# Deploy ke VPS UNISA

Node + PM2 + Nginx + Let's Encrypt, tanpa Docker (ADR 0004). Database tetap Supabase.
Hasil akhir: aplikasi di `https://<domain>`, runner dipicu PM2, Supabase Cron untuk runner dimatikan.

## 0. Yang dibutuhkan dari atasan

Akses SSH VPS (user dengan sudo), domain/subdomain yang A record-nya menunjuk ke IP VPS, port 80 dan 443 terbuka.

## 1. Siapkan server (sekali)

```bash
# Node 22+, Nginx, Certbot, PM2
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
# Node 22: pasang lewat nvm/NodeSource, lalu:
corepack enable && sudo npm i -g pm2
```

Keamanan dasar server (jalankan sebagai user yang punya sudo):

```bash
# Firewall: hanya SSH, HTTP, HTTPS.
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
# User biasa untuk aplikasi (tanpa sudo): jangan jalankan aplikasi sebagai root.
sudo adduser --disabled-password unisa
```

Langkah 2 sampai 3 dijalankan sebagai user `unisa` (`sudo -iu unisa`). Perintah yang dicetak `pm2 startup` dijalankan lagi sebagai user ber-sudo.

## 2. Ambil kode dan build

```bash
git clone https://github.com/RonaKaali/WHATSAPP-SHARE-UNISA.git unisa-wa-hub && cd unisa-wa-hub
pnpm install --frozen-lockfile
```

Buat `.env.production` (jangan masuk Git; isi sama dengan environment Vercel, lihat `.env.example`):
`NEXT_PUBLIC_APP_URL=https://<domain>`, kunci Supabase, `DATABASE_URL`, `KIRIMDEV_*`, `OPENROUTER_API_KEY`, `JOB_RUNNER_SECRET` (min. 32 karakter, sama dengan yang dipakai Cron lama).
Batasi akses file ini: `chmod 600 .env.production`.
Variabel `NEXT_PUBLIC_*` dibaca saat build, jadi file ini harus ada sebelum `pnpm build`:

```bash
set -a; . ./.env.production; set +a
pnpm build
```

## 3. Jalankan dengan PM2

```bash
pm2 start ecosystem.config.cjs
pm2 save && pm2 startup   # jalankan perintah yang dicetak, supaya hidup lagi setelah reboot
```

Dua proses: `unisa-web` (`next start` di 127.0.0.1:3000) dan `unisa-runner` (memanggil `/api/jobs/run` tiap 10 detik).

## 4. Nginx + HTTPS

Salin `deploy/nginx.conf.example`, ganti domain, aktifkan, lalu `sudo certbot --nginx -d <domain>`.
Zona `limit_req_zone` sudah ada di file contoh. Setelah Certbot, tambahkan HSTS di blok 443 (lihat komentar di file contoh), lalu `sudo nginx -t` sebelum reload. Di Vercel tidak ada Nginx: bila perlu, pakai Vercel Firewall untuk membatasi `/api/health`.

## 5. Pindahkan pemicu runner (jangan terlewat)

Runner tidak boleh dipicu dua sumber. Setelah `unisa-runner` jalan, matikan Supabase Cron untuk runner:
buka Supabase → SQL Editor, jalankan

```sql
select cron.unschedule('job-runner');
```

Jadwal `sync-templates` boleh tetap: ia hanya menambah job, yang dikerjakan runner VPS.
Kalau perlu kembali ke Vercel: jalankan ulang `supabase/setup/job-runner-cron.sql` dan `pm2 stop unisa-runner`.

## 6. Arahkan layanan luar ke domain baru

- Kirimdev: ubah URL webhook ke `https://<domain>/api/webhooks/kirimdev` (secret tetap).
- Supabase → Authentication → URL Configuration: Site URL dan Redirect URLs ke domain baru.

## 7. Cek

```bash
curl -s https://<domain>/api/health   # {"status":"ok","database":"ok","runner":"ok",...}
pm2 status
```

Pasang pemantau uptime (mis. UptimeRobot, interval 1 menit) ke `/api/health` agar runner mati atau database putus langsung ketahuan.
Penolakan webhook (413) tercatat di log PM2: `pm2 logs unisa-web` (cap waktu aktif lewat `time: true` di `ecosystem.config.cjs`).

`/api/health` dicache 10 detik per proses dan dibatasi laju di Nginx. Ia membalas 503 bila database tidak terjangkau atau runner tidak berdetak lebih dari 2 menit; cocok untuk pemantau uptime.

## Update versi

```bash
git pull origin main && pnpm install --frozen-lockfile
set -a; . ./.env.production; set +a; pnpm build
pm2 restart unisa-web
```
