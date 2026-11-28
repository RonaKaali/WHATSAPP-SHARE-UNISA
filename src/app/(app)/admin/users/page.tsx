import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { InviteDialog } from "./invite-dialog";
import { UsersTable, type UserRow } from "./users-table";

export const metadata: Metadata = { title: "Pengguna — UNISA WhatsApp Hub" };

export default async function UsersPage() {
  const me = await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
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
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-bold tracking-tight">Pengguna</h1>
          <p className="text-unisa-muted">Admin mengelola semua fitur. Staf CS menangani percakapan yang dialihkan ke staf.</p>
        </div>
        <InviteDialog />
      </div>
      {error ? (
        <p role="alert" className="rounded-[10px] border border-orange-200 bg-orange-50 px-4 py-3 text-unisa-danger">
          Daftar pengguna gagal dimuat. Muat ulang halaman.
        </p>
      ) : (
        <UsersTable rows={rows} />
      )}
    </>
  );
}
