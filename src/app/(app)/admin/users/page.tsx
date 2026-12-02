import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { PageHeader } from "@/components/page-header";
import { CreateUserDialog } from "./create-user-dialog";
import { UsersTable, type UserRow } from "./users-table";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Pengguna")} — UNISA WhatsApp Hub` };
}

export default async function UsersPage() {
  const t = await getT();
  const me = await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("pengguna").from("profiles")
    .select("id, name, email, role, is_active, created_at")
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });

  const rows: UserRow[] = (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    email: p.email,
    role: p.role === "admin" ? "admin" : "cs",
    isActive: p.is_active,
    createdAt: p.created_at,
    isMe: p.id === me.id,
  }));

  return (
    <>
      <PageHeader
        title={t("Pengguna")}
        description={t("Admin mengelola semua fitur. Staf CS menangani Kontak dan percakapan yang dialihkan ke staf.")}
        actions={<CreateUserDialog />}
      />
      {error ? (
        <p role="alert" className="rounded-lg border border-unisa-danger/30 bg-unisa-danger-soft px-4 py-3 text-unisa-danger">
          {t("Daftar pengguna gagal dimuat. Muat ulang halaman.")}</p>
      ) : (
        <UsersTable rows={rows} />
      )}
    </>
  );
}
