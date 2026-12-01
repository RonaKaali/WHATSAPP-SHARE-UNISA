import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Domain email khusus user test; dipakai untuk membersihkan data test. */
export const TEST_EMAIL_DOMAIN = "test.unisa-wa-hub.invalid";

function env(name: string): string | undefined {
  return process.env[name] || undefined;
}

export const testDbConfig = {
  url: env("SUPABASE_URL") ?? env("NEXT_PUBLIC_SUPABASE_URL"),
  publishableKey: env("SUPABASE_PUBLISHABLE_KEY") ?? env("SUPABASE_ANON_KEY") ?? env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  serviceRoleKey: env("SUPABASE_SERVICE_ROLE_KEY") ?? env("SUPABASE_SECRET_KEY"),
};

export const hasTestDb = Boolean(testDbConfig.url && testDbConfig.publishableKey && testDbConfig.serviceRoleKey);

const noPersist = { auth: { persistSession: false, autoRefreshToken: false } };

/** Klien service role: melewati RLS. Hanya untuk menyiapkan & memeriksa data test. */
export function adminClient(): SupabaseClient {
  return createClient(testDbConfig.url!, testDbConfig.serviceRoleKey!, noPersist);
}

/** Klien seperti browser yang belum login (tunduk pada RLS). */
export function anonClient(): SupabaseClient {
  return createClient(testDbConfig.url!, testDbConfig.publishableKey!, noPersist);
}

let counter = 0;
export function testEmail(label: string): string {
  return `${label}-${Date.now()}-${++counter}@${TEST_EMAIL_DOMAIN}`;
}

export type TestUser = { id: string; email: string; password: string };

export async function createTestUser(opts: {
  label: string;
  role?: "admin" | "cs";
  name?: string;
  isActive?: boolean;
}): Promise<TestUser> {
  const admin = adminClient();
  const email = testEmail(opts.label);
  const password = `Pw-${crypto.randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: opts.name ?? opts.label },
  });
  if (error || !data.user) throw new Error(`createTestUser gagal: ${error?.message}`);
  // Peran & status hanya disimpan di profiles (user baru selalu Staf CS aktif).
  const changes: { role?: "admin"; is_active?: false } = {};
  if (opts.role === "admin") changes.role = "admin";
  if (opts.isActive === false) changes.is_active = false;
  if (Object.keys(changes).length > 0) {
    const { error: updateError } = await admin.schema("pengguna").from("profiles").update(changes).eq("id", data.user.id);
    if (updateError) throw new Error(`atur profil user test gagal: ${updateError.message}`);
  }
  return { id: data.user.id, email, password };
}

/** Klien yang sudah login sebagai user test (tunduk pada RLS). */
export async function signedInClient(user: TestUser): Promise<SupabaseClient> {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error) throw new Error(`login user test gagal: ${error.message}`);
  return client;
}

/** Nomor seluler acak berformat E.164 untuk data test (+62811 + 8 digit). */
export function testPhone(): string {
  const digits = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).join("");
  return `+62811${digits}`;
}

/**
 * Mencatat baris yang dibuat test agar bisa dihapus lagi lewat service role.
 * Database test dipakai bersama database pengembangan, jadi test hanya menghapus miliknya sendiri.
 */
export function rowTracker() {
  const created: Record<string, string[]> = {};
  return {
    track(table: string, id: string) {
      (created[table] ??= []).push(id);
      return id;
    },
    async cleanup(order: string[]) {
      // Tabel yang dicatat tetapi tidak ada di daftar pembersihan akan meninggalkan data uji di database.
      const missed = Object.keys(created).filter((t) => created[t]!.length > 0 && !order.includes(t));
      if (missed.length > 0) throw new Error(`rowTracker: tabel tidak ikut dibersihkan: ${missed.join(", ")}`);
      const admin = adminClient();
      for (const table of order) {
        if (!/^[a-z_]+\.[a-z_]+$/.test(table)) throw new Error(`rowTracker: tulis nama "schema.tabel", bukan "${table}"`);
        const ids = created[table] ?? [];
        // Nama ditulis "schema.tabel", mis. "kontak.contacts".
        const [schema, name] = table.split(".") as [string, string];
        if (ids.length > 0) {
          const { error } = await admin.schema(schema).from(name).delete().in("id", ids);
          if (error) throw new Error(`rowTracker: gagal membersihkan ${table}: ${error.message}`);
        }
        created[table] = [];
      }
    },
  };
}

/**
 * Hapus semua user test (profil ikut terhapus lewat cascade) beserta catatan audit log yang dibuat
 * oleh atau tentang user test itu, agar database bersama tidak menyimpan jejak test.
 */
export async function deleteTestUsers(): Promise<void> {
  const admin = adminClient();
  const ids: string[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers gagal: ${error.message}`);
    ids.push(...data.users.filter((u) => u.email?.endsWith(`@${TEST_EMAIL_DOMAIN}`)).map((u) => u.id));
    if (data.users.length < 200) break;
  }
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    for (const column of ["actor_id", "entity_id"] as const) {
      const { error } = await admin.schema("sistem").from("audit_log").delete().in(column, chunk);
      if (error) throw new Error(`audit log test gagal dibersihkan: ${error.message}`);
    }
  }
  for (const id of ids) await admin.auth.admin.deleteUser(id);
}
