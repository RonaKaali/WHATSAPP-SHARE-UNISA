import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TEMPLATE_CATEGORY_LABEL, TEMPLATE_STATUS_LABEL } from "@/domain/templates";
import { SyncButton } from "./sync-button";

export const metadata: Metadata = { title: "Template — UNISA WhatsApp Hub" };

const dateTime = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

export default async function TemplatesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: templates, error }, { count: accountCount }] = await Promise.all([
    supabase.schema("pesan").from("templates").select("id, name, language, category, status, body_text, variable_count, available, synced_at").order("available", { ascending: false }).order("name"),
    supabase.schema("pesan").from("whatsapp_accounts").select("id", { count: "exact", head: true }),
  ]);
  const hasApiKey = Boolean(process.env.KIRIMDEV_API_KEY?.trim());
  const lastSync = (templates ?? []).reduce<string | null>((max, t) => (!max || t.synced_at > max ? t.synced_at : max), null);
  const rows = templates ?? [];

  return (
    <>
      <PageHeader
        title="Template"
        description="Template WhatsApp yang sudah dibuat dan diajukan di dashboard Kirimdev. Hanya Template yang disetujui Meta yang bisa dipakai untuk Kampanye."
        actions={<SyncButton disabled={!hasApiKey || !accountCount} />}
      />

      {!hasApiKey ? (
        <Notice tone="info">
          Sinkron belum bisa dijalankan: API key Kirimdev belum dipasang. Setelah atasan memberikannya, isi <code>KIRIMDEV_API_KEY</code> di Vercel lalu
          Redeploy (lihat <code>docs/kebutuhan-dari-atasan.md</code>).
        </Notice>
      ) : !accountCount ? (
        <Notice tone="info">
          Belum ada nomor WhatsApp UNISA yang terdaftar. Daftarkan <code>phone_number_id</code> dulu (lihat <code>docs/setup-kirimdev.md</code> langkah 2).
        </Notice>
      ) : null}

      {error ? (
        <Notice tone="error">Daftar Template gagal dimuat. Muat ulang halaman.</Notice>
      ) : rows.length === 0 ? (
        <section className="grid justify-items-center gap-3 rounded-2xl border border-unisa-border bg-white px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-xl bg-unisa-mint text-unisa-green-dark">
            <FileText className="size-5" aria-hidden="true" />
          </span>
          <p className="font-semibold">Belum ada Template</p>
          <p className="max-w-[46ch] text-[13px] text-unisa-muted">
            Template dibuat dan diajukan ke Meta di dashboard Kirimdev. Setelah itu tekan Sinkron sekarang; sinkron juga berjalan otomatis tiap jam.
          </p>
        </section>
      ) : (
        <section className="grid gap-2">
          <p className="text-[13px] text-unisa-muted">
            {rows.filter((t) => t.available).length} dari {rows.length} Template bisa dipakai.
            {lastSync ? ` Sinkron terakhir ${dateTime.format(new Date(lastSync))} WIB.` : ""}
          </p>
          <div className="overflow-hidden rounded-2xl border border-unisa-border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Template</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Variabel</TableHead>
                  <TableHead className="w-[42%]">Isi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((t) => (
                  <TableRow key={t.id} className={t.available ? "align-top" : "align-top opacity-60"}>
                    <TableCell>
                      <span className="block font-semibold">{t.name}</span>
                      <span className="text-[12px] text-unisa-muted uppercase">{t.language}</span>
                    </TableCell>
                    <TableCell>{t.category ? (TEMPLATE_CATEGORY_LABEL[t.category] ?? t.category) : "—"}</TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                          t.available ? "bg-unisa-mint text-unisa-green-dark" : "bg-unisa-canvas text-unisa-muted"
                        }`}
                      >
                        {t.available ? "Bisa dipakai" : (TEMPLATE_STATUS_LABEL[t.status] ?? t.status) + (t.status === "approved" ? " (tidak ada di Kirimdev)" : "")}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{t.variable_count}</TableCell>
                    <TableCell className="text-[13px] whitespace-pre-wrap text-unisa-text">{t.body_text ?? <span className="text-unisa-muted">Tanpa isi teks</span>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}
    </>
  );
}
