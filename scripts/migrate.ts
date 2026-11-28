/**
 * Menjalankan file SQL di supabase/migrations secara berurutan ke database DATABASE_URL.
 * Tanpa Docker dan tanpa Supabase CLI. File yang sudah dijalankan dicatat di tabel public._migrations.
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
  await sql`create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now())`;
  await sql`alter table public._migrations enable row level security`;
  const applied = new Set((await sql<{ name: string }[]>`select name from public._migrations`).map((r) => r.name));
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
      await tx`insert into public._migrations (name) values (${file})`;
    });
    console.log(`migrasi dijalankan: ${file}`);
    count++;
  }
  console.log(count === 0 ? "database sudah terbaru" : `${count} migrasi dijalankan`);
} finally {
  await sql.end();
}
