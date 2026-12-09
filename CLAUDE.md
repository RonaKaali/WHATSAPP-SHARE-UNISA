@AGENTS.md

# UNISA WhatsApp Hub — catatan untuk Claude Code

Baca dulu `docs/panduan-tim.md` (aturan tim) dan `plans/whatsapp-unisa.md` (rencana fase dan kriteria selesai).

- **Satu database Supabase = produksi.** Aplikasi lokal, test, dan CI memakai project yang sama. Jangan menghapus
  atau mengubah data nyata tanpa konfirmasi. Test hanya membuat dan menghapus datanya sendiri.
- **Migrasi langsung kena produksi** (CI menjalankan `pnpm db:migrate` di setiap push/PR). Tambah file baru di
  `supabase/migrations/`, jangan ubah yang lama; perbarui `src/lib/supabase/database.types.ts` dan
  `docs/database-schema.md`.
- Sebelum commit: `pnpm lint`, `pnpm typecheck`, `pnpm vitest run --project unit`; test database penuh (`pnpm test`)
  menjeda job runner produksi sementara, jadi jalankan bila perlu saja.
- Jangan pernah menulis, mencetak, atau meng-commit rahasia (`.env*`, API key, secret webhook, password).
- Teks antarmuka bahasa Indonesia dengan istilah `GLOSSARY.md`, dibungkus `t()`, terjemahan Inggris di
  `src/i18n/en.ts`.
- Logika murni di `src/domain/` (dengan test unit), akses database/integrasi di `src/server/`, adaptor Kirimdev dan
  OpenRouter punya versi palsu di `src/test/fakes.ts` untuk test.
