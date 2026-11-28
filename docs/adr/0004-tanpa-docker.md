# Tanpa Docker: test di project Supabase cloud, deploy Vercel lalu VPS dengan PM2

Tim tidak memakai Docker. Test otomatis berjalan terhadap project Supabase khusus test di cloud (bukan Supabase lokal, yang membutuhkan Docker), sehingga Auth dan RLS yang diuji sama dengan produksi. Kode dikolaborasikan lewat GitHub; Vercel men-deploy otomatis dari GitHub sampai UNISA menyediakan VPS, lalu aplikasi berjalan di VPS dengan Node + PM2 + Nginx.

## Consequences

- Test yang memakai database dijalankan berurutan (tidak paralel) dan setiap developer serta CI sebaiknya memakai project test sendiri agar data test tidak bertabrakan.
- Kredensial project test tidak boleh sama dengan produksi.
