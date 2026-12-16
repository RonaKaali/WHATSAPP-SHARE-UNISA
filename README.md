# UNISA WhatsApp Hub

Promosi kampus kepada Calon Mahasiswa dan informasi kepada Mahasiswa Baru Universitas 'Aisyiyah Bandung lewat WhatsApp resmi (Kirimdev), dengan balasan otomatis AI (OpenRouter) dan inbox Staf CS.

- Kebutuhan produk: [`plans/prd-whatsapp-unisa.md`](plans/prd-whatsapp-unisa.md)
- Rencana fase: [`plans/whatsapp-unisa.md`](plans/whatsapp-unisa.md)
- Istilah: [`GLOSSARY.md`](GLOSSARY.md) · Keputusan arsitektur: [`docs/adr/`](docs/adr/)
- Prototype UI: [`design/prototype/dashboard.html`](design/prototype/dashboard.html)
- **Anggota tim baru: mulai dari [`docs/panduan-tim.md`](docs/panduan-tim.md)** (akses, setup laptop, aturan penting, sisa pekerjaan).

## Stack

Next.js 16 (App Router, `src/proxy.ts`) · React 19 · Tailwind CSS 4 · shadcn/ui · Supabase (Postgres, Auth, RLS) · Zod · Vitest · pnpm. Tanpa Docker (ADR 0004).

## Menjalankan di laptop

1. Node.js 22+ dan pnpm 10: `corepack enable`.
2. `pnpm install`
3. Salin `.env.example` menjadi `.env.local`, isi dengan project Supabase pengembangan.
4. `pnpm db:migrate` (memakai `DATABASE_URL` di environment) lalu `pnpm dev`.

## Test

- `pnpm test` menjalankan test unit dan test database.
- Test database memakai **project Supabase yang sama dengan produksi** (keputusan 7 Desember 2026). Isi `.env.test.local` (lihat `.env.example`), lalu `pnpm test`. Tanpa file itu, test database dilewati dengan peringatan; di CI test database wajib jalan.
- Test hanya membuat dan menghapus datanya sendiri. Selama test database berjalan, job runner produksi **dijeda otomatis** (`sistem.ai_settings.runner_paused_until`, maksimal 20 menit) agar tidak mengambil job buatan test.
- User test memakai domain email `@test.unisa-wa-hub.invalid` dan dihapus otomatis setelah test.
- `pnpm typecheck` dan `pnpm lint` harus bersih sebelum commit.

## Skema & tipe database

- Gambaran tabel, relasi, hak akses, dan aturan bisnis: [docs/database-schema.md](docs/database-schema.md).
- Migrasi ada di `supabase/migrations/` dan diterapkan berurutan. Jangan mengubah migrasi yang sudah diterapkan; tambahkan migrasi baru.
- **Tipe database**: `src/lib/supabase/database.types.ts` dihasilkan dari skema. Setelah menambah migrasi, buat ulang dengan
  `pnpm db:types` (perlu `SUPABASE_PROJECT_ID` dan `pnpm dlx supabase login` sekali; tanpa Docker), lalu perbarui `docs/database-schema.md`.

## CI (GitHub Actions)

CI menjalankan lint, typecheck, migrasi, dan test di setiap push ke `main` dan setiap pull request. Secret repo: `SUPABASE_TEST_URL`, `SUPABASE_TEST_PUBLISHABLE_KEY`, `SUPABASE_TEST_SERVICE_ROLE_KEY`, `SUPABASE_TEST_DATABASE_URL` (project test milik CI).

## Template email Supabase

Agar tautan reset password dan undangan bekerja dengan render sisi server, ubah template email di Supabase (Authentication → Email Templates) agar tautannya menuju:

- Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/update-password`
- Undangan: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/update-password`

Atur juga **Site URL** dan **Redirect URLs** (Authentication → URL Configuration) ke URL aplikasi.

## Deploy

- **Vercel**: otomatis dari branch `main` (environment variables sesuai `.env.example`; runner dipicu Supabase Cron, lihat `docs/setup-kirimdev.md`).
- **VPS UNISA** (Node + PM2 + Nginx + Let's Encrypt, tanpa Docker): [`docs/deploy-vps.md`](docs/deploy-vps.md).
- **Health check**: `GET /api/health` membalas 200 bila database terjangkau dan runner berdetak (503 bila tidak).
- Webhook Kirimdev: lihat [`docs/setup-kirimdev.md`](docs/setup-kirimdev.md). Body webhook dibatasi 256 KB (413 bila lebih).
