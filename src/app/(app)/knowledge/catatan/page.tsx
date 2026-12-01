import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { KnowledgeTabs } from "../knowledge-tabs";
import { KbItemActions, NoteDialog, type NoteItem } from "../kb-items";

export const metadata: Metadata = { title: "Catatan — Knowledge Base — UNISA WhatsApp Hub" };

const dateTime = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium" });

export default async function NotesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").from("knowledge_notes").select("id, title, body, is_active, updated_at").order("is_active", { ascending: false }).order("updated_at", { ascending: false });
  const items = (data ?? []).map((n) => ({ id: n.id, title: n.title, body: n.body, isActive: n.is_active, updatedAt: n.updated_at }));

  return (
    <>
      <PageHeader title="Knowledge Base" description="Sumber jawaban AI. AI hanya menyebut fakta dari Program Studi aktif, FAQ aktif, dan Catatan aktif di sini." actions={<NoteDialog />} />
      <KnowledgeTabs active="notes" />
      {error ? <Notice tone="error">Catatan gagal dimuat. Muat ulang halaman.</Notice> : null}
      {items.length === 0 ? (
        <section className="grid justify-items-center gap-2 rounded-2xl border border-unisa-border bg-white px-6 py-12 text-center">
          <p className="font-semibold">Belum ada catatan</p>
          <p className="max-w-[52ch] text-[13px] text-unisa-muted">Tambahkan informasi seperti jadwal gelombang PMB, alamat kampus, atau kontak bagian keuangan. Nonaktifkan catatan yang sudah lewat.</p>
        </section>
      ) : (
        <ul className="grid gap-3" aria-label="Daftar catatan">
          {items.map((n: NoteItem & { updatedAt: string }) => (
            <li key={n.id} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-4 rounded-2xl border border-unisa-border bg-white p-4 max-[720px]:grid-cols-1 ${n.isActive ? "" : "opacity-70"}`}>
              <div className="grid min-w-0 gap-1.5">
                <p className="flex flex-wrap items-center gap-2 text-xs text-unisa-muted">
                  Diubah {dateTime.format(new Date(n.updatedAt))}
                  {n.isActive ? null : <span className="rounded-md bg-unisa-gold-soft px-2 py-0.5 font-semibold text-[#8a6d14]">Nonaktif, tidak dipakai AI</span>}
                </p>
                <p className="font-semibold">{n.title}</p>
                <p className="line-clamp-6 text-[14px] whitespace-pre-wrap text-unisa-muted">{n.body}</p>
              </div>
              <KbItemActions kind="note" id={n.id} isActive={n.isActive} label={n.title}>
                <NoteDialog note={n} />
              </KbItemActions>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
