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
  const [{ data: templates, error }, { count: accountCount }, { data: drafts }] = await Promise.all([
    supabase.schema("pesan").from("templates").select("id, name, language, category, status, body_text, variable_count, available, synced_at").order("available", { ascending: false }).order("name"),
    supabase.schema("pesan").from("whatsapp_accounts").select("id", { count: "exact", head: true }),
    supabase.schema("pesan").from("template_drafts").select("id, name, category, body_text, footer_text, note, status, submit_error, submitted_at").order("created_at"),
  ]);
  const pendingDrafts = (drafts ?? []).filter((d) => d.status !== "submitted");
  const hasApiKey = Boolean(process.env.KIRIMDEV_API_KEY?.trim());
  const lastSync = (templates ?? []).reduce<string | null>((max, t) => (!max || t.synced_at > max ? t.synced_at : max), null);
  const rows = templates ?? [];

  return (
    <>
      <PageHeader
        title="Template"
        description="Template WhatsApp dari Kirimdev. Draf di bawah diajukan ke Meta saat Sinkron sekarang. Hanya Template yang disetujui Meta yang bisa dipakai untuk Kampanye."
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

      {(drafts ?? []).length > 0 ? (
        <section className="grid gap-2" aria-labelledby="drafts-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="drafts-title" className="text-[15px] font-bold">
              Draf Template
            </h2>
            <p className="text-[13px] text-unisa-muted">
              {pendingDrafts.length > 0
                ? `${pendingDrafts.length} draf akan diajukan ke Meta saat Sinkron sekarang. Persetujuan Meta biasanya beberapa menit sampai 24 jam.`
                : "Semua draf sudah diajukan. Statusnya terlihat di daftar Template."}
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-3 max-[1100px]:grid-cols-1">
            {(drafts ?? []).map((d) => (
              <li key={d.id} className="grid content-start gap-2 rounded-2xl border border-unisa-border bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{d.name}</span>
                  <span className="flex gap-1.5 text-[12px] font-semibold">
                    <span className="rounded-full bg-unisa-canvas px-2.5 py-0.5 text-unisa-muted">{TEMPLATE_CATEGORY_LABEL[d.category] ?? d.category}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 ${
                        d.status === "submitted" ? "bg-unisa-mint text-unisa-green-dark" : d.status === "failed" ? "bg-orange-50 text-unisa-danger" : "bg-unisa-gold-soft text-[#8a6d14]"
                      }`}
                    >
                      {d.status === "submitted" ? "Sudah diajukan" : d.status === "failed" ? "Gagal diajukan" : "Belum diajukan"}
                    </span>
                  </span>
                </div>
                <p className="rounded-xl bg-[#efe7de] p-3 text-[13px] whitespace-pre-wrap text-unisa-text">
                  {d.body_text}
                  {d.footer_text ? <span className="mt-1.5 block text-[12px] text-unisa-muted">{d.footer_text}</span> : null}
                </p>
                {d.note ? <p className="text-[12.5px] text-unisa-muted">{d.note}</p> : null}
                {d.status === "failed" && d.submit_error ? <p className="text-[12.5px] text-unisa-danger">{d.submit_error}</p> : null}
                {d.status === "submitted" && d.submitted_at ? <p className="text-[12.5px] text-unisa-muted">Diajukan {dateTime.format(new Date(d.submitted_at))} WIB</p> : null}
              </li>
            ))}
          </ul>
        </section>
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
            Template muncul di sini setelah Sinkron sekarang: draf di atas diajukan ke Meta, dan Template yang dibuat di dashboard Kirimdev ikut terambil. Sinkron juga berjalan otomatis tiap jam.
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
