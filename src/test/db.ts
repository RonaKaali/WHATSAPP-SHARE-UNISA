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
    const { error: updateError } = await admin.from("profiles").update(changes).eq("id", data.user.id);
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

/** Hapus semua user test (profil ikut terhapus lewat cascade). */
export async function deleteTestUsers(): Promise<void> {
  const admin = adminClient();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers gagal: ${error.message}`);
    const testUsers = data.users.filter((u) => u.email?.endsWith(`@${TEST_EMAIL_DOMAIN}`));
    for (const user of testUsers) await admin.auth.admin.deleteUser(user.id);
    if (data.users.length < 200) break;
  }
}
