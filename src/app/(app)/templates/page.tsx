import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TEMPLATE_CATEGORY_LABEL, TEMPLATE_STATUS_LABEL } from "@/domain/templates";
import { SyncButton } from "./sync-button";
import { getFormat, getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Template")} — UNISA WhatsApp Hub` };
}


export default async function TemplatesPage() {
  const t = await getT();
  const fmt = await getFormat();
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: templates, error }, { count: accountCount }, { data: drafts }] = await Promise.all([
    supabase.schema("pesan").from("templates").select("id, name, language, category, status, body_text, variable_count, available, synced_at").order("available", { ascending: false }).order("name"),
    supabase.schema("pesan").from("whatsapp_accounts").select("id", { count: "exact", head: true }),
    supabase.schema("pesan").from("template_drafts").select("id, name, category, body_text, footer_text, note, status, submit_error, submitted_at").order("created_at"),
  ]);
  const pendingDrafts = (drafts ?? []).filter((d) => d.status !== "submitted");
  const hasApiKey = Boolean(process.env.KIRIMDEV_API_KEY?.trim());
  const lastSync = (templates ?? []).reduce<string | null>((max, row) => (!max || row.synced_at > max ? row.synced_at : max), null);
  const rows = templates ?? [];

  return (
    <>
      <PageHeader
        title={t("Template")}
        description={t("Template WhatsApp dari Kirimdev. Draf di bawah diajukan ke Meta saat Sinkron sekarang. Hanya Template yang disetujui Meta yang bisa dipakai untuk Kampanye.")}
        actions={<SyncButton disabled={!hasApiKey || !accountCount} />}
      />

      {!hasApiKey ? (
        <Notice tone="info">
          {t("Sinkron belum bisa dijalankan: API key Kirimdev belum dipasang. Setelah atasan memberikannya, isi {key} di Vercel lalu Redeploy (lihat {doc}).", { key: "KIRIMDEV_API_KEY", doc: "docs/kebutuhan-dari-atasan.md" })}
        </Notice>
      ) : !accountCount ? (
        <Notice tone="info">
          {t("Belum ada nomor WhatsApp UNISA yang terdaftar. Daftarkan {id} dulu (lihat {doc} langkah 2).", { id: "phone_number_id", doc: "docs/setup-kirimdev.md" })}
        </Notice>
      ) : null}

      {(drafts ?? []).length > 0 ? (
        <section className="grid gap-2" aria-labelledby="drafts-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="drafts-title" className="text-[15px] font-extrabold">
              {t("Draf Template")}</h2>
            <p className="text-[13px] text-unisa-muted">
              {pendingDrafts.length > 0
                ? t("{n} draf akan diajukan ke Meta saat Sinkron sekarang. Persetujuan Meta biasanya beberapa menit sampai 24 jam.", { n: pendingDrafts.length })
                : t("Semua draf sudah diajukan. Statusnya terlihat di daftar Template.")}
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-3 max-[1100px]:grid-cols-1">
            {(drafts ?? []).map((d) => (
              <li key={d.id} className="grid content-start gap-2 unisa-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{d.name}</span>
                  <span className="flex gap-1.5 text-[12px] font-semibold">
                    <span className="rounded-full bg-unisa-canvas px-2.5 py-0.5 text-unisa-muted">{t(TEMPLATE_CATEGORY_LABEL[d.category] ?? d.category)}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 ${
                        d.status === "submitted" ? "bg-unisa-mint text-unisa-accent" : d.status === "failed" ? "bg-unisa-danger-soft text-unisa-danger" : "bg-unisa-gold-soft text-unisa-gold-text"
                      }`}
                    >
                      {d.status === "submitted" ? t("Sudah diajukan") : d.status === "failed" ? t("Gagal diajukan") : t("Belum diajukan")}
                    </span>
                  </span>
                </div>
                <p className="rounded-xl bg-unisa-chat p-3 text-[13px] whitespace-pre-wrap text-unisa-text">
                  {d.body_text}
                  {d.footer_text ? <span className="mt-1.5 block text-[12px] text-unisa-muted">{d.footer_text}</span> : null}
                </p>
                {d.note ? <p className="text-[12.5px] text-unisa-muted">{d.note}</p> : null}
                {d.status === "failed" && d.submit_error ? <p className="text-[12.5px] text-unisa-danger">{t(d.submit_error)}</p> : null}
                {d.status === "submitted" && d.submitted_at ? <p className="text-[12.5px] text-unisa-muted">{t("Diajukan {waktu} WIB", { waktu: fmt.date(d.submitted_at, "mediumTime") })}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {error ? (
        <Notice tone="error">{t("Daftar Template gagal dimuat. Muat ulang halaman.")}</Notice>
      ) : rows.length === 0 ? (
        <section className="grid justify-items-center gap-3 unisa-card px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-xl bg-unisa-mint text-unisa-accent">
            <FileText className="size-5" aria-hidden="true" />
          </span>
          <p className="font-semibold">{t("Belum ada Template")}</p>
          <p className="max-w-[46ch] text-[13px] text-unisa-muted">
            {t("Template muncul di sini setelah Sinkron sekarang: draf di atas diajukan ke Meta, dan Template yang dibuat di dashboard Kirimdev ikut terambil. Sinkron juga berjalan otomatis tiap jam.")}</p>
        </section>
      ) : (
        <section className="grid gap-2">
          <p className="text-[13px] text-unisa-muted">
            {t("{n} dari {total} Template bisa dipakai.", { n: rows.filter((row) => row.available).length, total: rows.length })}
            {lastSync ? ` ${t("Sinkron terakhir {waktu} WIB.", { waktu: fmt.date(lastSync, "mediumTime") })}` : ""}
          </p>
          <div className="overflow-hidden unisa-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Template|satu")}</TableHead>
                  <TableHead>{t("Kategori")}</TableHead>
                  <TableHead>{t("Status")}</TableHead>
                  <TableHead className="text-right">{t("Variabel")}</TableHead>
                  <TableHead className="w-[42%]">{t("Isi")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((tpl) => (
                  <TableRow key={tpl.id} className={tpl.available ? "align-top" : "align-top opacity-60"}>
                    <TableCell>
                      <span className="block font-semibold">{tpl.name}</span>
                      <span className="text-[12px] text-unisa-muted uppercase">{tpl.language}</span>
                    </TableCell>
                    <TableCell>{tpl.category ? t(TEMPLATE_CATEGORY_LABEL[tpl.category] ?? tpl.category) : "—"}</TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                          tpl.available ? "bg-unisa-mint text-unisa-accent" : "bg-unisa-canvas text-unisa-muted"
                        }`}
                      >
                        {tpl.available ? t("Bisa dipakai") : t(TEMPLATE_STATUS_LABEL[tpl.status] ?? tpl.status) + (tpl.status === "approved" ? ` (${t("tidak ada di Kirimdev")})` : "")}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{tpl.variable_count}</TableCell>
                    <TableCell className="text-[13px] whitespace-pre-wrap text-unisa-text">{tpl.body_text ?? <span className="text-unisa-muted">{t("Tanpa isi teks")}</span>}</TableCell>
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
