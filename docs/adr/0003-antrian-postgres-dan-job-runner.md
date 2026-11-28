# Antrian pekerjaan di Postgres dengan job runner yang dipicu dari luar

Pekerjaan latar belakang (memproses webhook, mengirim Kampanye, membalas dengan AI, sinkron Template) disimpan sebagai baris di tabel `jobs` dan diambil dengan `FOR UPDATE SKIP LOCKED`. Pekerjaan itu dijalankan oleh satu endpoint job runner yang terproteksi secret dan bekerja dalam batas waktu per pemicuan. Aplikasi mula-mula di-deploy ke Vercel, yang tidak bisa menjalankan proses yang selalu hidup, dan cron Vercel paket Hobby hanya sekali sehari. Karena itu runner dipicu oleh Supabase Cron (pg_cron + pg_net) setiap beberapa detik. Setelah pindah ke VPS kampus, runner yang sama dipicu oleh proses PM2, tanpa mengubah logika. Redis dan worker permanen tidak dipakai agar stack tetap Supabase + Next.js.

## Considered Options

- Worker Node permanen: ditolak karena tidak bisa berjalan di Vercel.
- Supabase Edge Functions untuk semua logika: ditolak karena logika bisnis jadi terbelah di dua runtime dan sulit dibawa ke VPS.

## Consequences

- Batas laju kirim harus disimpan di database (bukan memori), karena beberapa pemicuan runner bisa berjalan bersamaan.
- Latensi balasan AI bergantung pada interval pemicu ditambah jeda debounce.
