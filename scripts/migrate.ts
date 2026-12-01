/**
 * Menjalankan file SQL di supabase/migrations secara berurutan ke database DATABASE_URL.
 * Tanpa Docker dan tanpa Supabase CLI. File yang sudah dijalankan dicatat di tabel sistem._migrations.
 *
 * Pemakaian: node --env-file=.env.test.local scripts/migrate.ts
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL belum diatur.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });
const dir = join(import.meta.dirname, "..", "supabase", "migrations");

try {
  // Database lama (sebelum migrasi 0017) masih menyimpan catatan di public._migrations; 0017 memindahkannya.
  const [legacy] = await sql<{ exists: boolean }[]>`select to_regclass('public._migrations') is not null as exists`;
  const table = legacy?.exists ? "public._migrations" : "sistem._migrations";
  if (!legacy?.exists) {
    await sql`create schema if not exists sistem`;
    await sql`create table if not exists sistem._migrations (name text primary key, applied_at timestamptz not null default now())`;
    await sql`alter table sistem._migrations enable row level security`;
  }
  const applied = new Set((await sql.unsafe<{ name: string }[]>(`select name from ${table}`)).map((r) => r.name));
  // Migrasi yang dijalankan lewat Supabase (dashboard, CLI, atau connector) tercatat di
  // supabase_migrations.schema_migrations dengan nama file tanpa ".sql"; anggap sudah dijalankan.
  const [registry] = await sql<{ exists: boolean }[]>`select to_regclass('supabase_migrations.schema_migrations') is not null as exists`;
  if (registry?.exists) {
    for (const r of await sql<{ name: string }[]>`select name from supabase_migrations.schema_migrations where name is not null`) {
      applied.add(`${r.name}.sql`);
    }
  }
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const body = await readFile(join(dir, file), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      // 0017 memindahkan public._migrations ke sistem di dalam transaksi yang sama.
      const target = (await tx<{ t: string | null }[]>`select coalesce(to_regclass('public._migrations')::text, 'sistem._migrations') as t`)[0]!.t!;
      await tx.unsafe(`insert into ${target} (name) values ($1)`, [file]);
    });
    console.log(`migrasi dijalankan: ${file}`);
    count++;
  }
  console.log(count === 0 ? "database sudah terbaru" : `${count} migrasi dijalankan`);
} finally {
  await sql.end();
}
