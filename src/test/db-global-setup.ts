import { loadEnv } from "vite";

export default function setup() {
  const env = { ...loadEnv("test", process.cwd(), ""), ...process.env };
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY ?? env.SUPABASE_SECRET_KEY;
  if (url && key) return;
  const message =
    "Test database dilewati: kredensial project Supabase test belum ada (.env.test.local). Lihat README.";
  if (env.CI) throw new Error(message);
  console.warn(`\n⚠ ${message}\n`);
}
