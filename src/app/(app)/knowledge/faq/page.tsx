import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { FAQ_CATEGORIES, FAQ_CATEGORY_LABEL, asFaqCategory, type FaqCategory } from "@/domain/ai";
import { KnowledgeTabs } from "../knowledge-tabs";
import { FaqDialog, KbItemActions, type FaqItem } from "../kb-items";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("FAQ — Knowledge Base")} — UNISA WhatsApp Hub` };
}

export default async function FaqPage({ searchParams }: PageProps<"/knowledge/faq">) {
  const t = await getT();
  await requireAdmin();
  const { kategori } = await searchParams;
  const filter = typeof kategori === "string" && (FAQ_CATEGORIES as readonly string[]).includes(kategori) ? (kategori as FaqCategory) : null;
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").from("faqs").select("id, category, question, answer, is_active").order("is_active", { ascending: false }).order("created_at");
  const all: FaqItem[] = (data ?? []).map((f) => ({ id: f.id, category: asFaqCategory(f.category), question: f.question, answer: f.answer, isActive: f.is_active }));
  const items = filter ? all.filter((f) => f.category === filter) : all;
  const count = (c: FaqCategory) => all.filter((f) => f.category === c).length;

  return (
    <>
      <PageHeader title={t("Knowledge Base")} description={t("Sumber jawaban AI. AI hanya menyebut fakta dari Program Studi aktif, FAQ aktif, dan Catatan aktif di sini.")} actions={<FaqDialog />} />
      <KnowledgeTabs active="faq" />
      {error ? <Notice tone="error">{t("FAQ gagal dimuat. Muat ulang halaman.")}</Notice> : null}

      <nav aria-label={t("Saring kategori")} className="flex flex-wrap gap-1.5">
        <Link href="/knowledge/faq" aria-current={filter ? undefined : "page"} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${filter ? "border border-unisa-border bg-unisa-surface text-unisa-muted hover:text-unisa-text" : "unisa-pill-dark"}`}>
          {t("Semua")} ({all.length})
        </Link>
        {FAQ_CATEGORIES.map((c) => (
          <Link
            key={c}
            href={`/knowledge/faq?kategori=${c}`}
            aria-current={filter === c ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${filter === c ? "unisa-pill-dark" : "border border-unisa-border bg-unisa-surface text-unisa-muted hover:text-unisa-text"}`}
          >
            {t(`${FAQ_CATEGORY_LABEL[c]}|kategori`)} ({count(c)})
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <section className="grid justify-items-center gap-2 unisa-card px-6 py-12 text-center">
          <p className="font-semibold">{filter ? t("Belum ada FAQ {category}", { category: t(`${FAQ_CATEGORY_LABEL[filter]}|kategori`) }) : t("Belum ada FAQ")}</p>
          <p className="max-w-[52ch] text-[13px] text-unisa-muted">
            {t("Tambahkan pertanyaan yang sering diajukan calon mahasiswa: biaya, jadwal PMB, syarat, beasiswa. Tanpa FAQ, AI mengalihkan pertanyaan fakta ke staf.")}</p>
        </section>
      ) : (
        <ul className="grid gap-3" aria-label={t("Daftar FAQ")}>
          {items.map((f) => (
            <li key={f.id} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-4 unisa-card p-4 max-[720px]:grid-cols-1 ${f.isActive ? "" : "opacity-70"}`}>
              <div className="grid min-w-0 gap-1.5">
                <p className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-unisa-canvas px-2 py-0.5 font-bold">{t(`${FAQ_CATEGORY_LABEL[f.category]}|kategori`)}</span>
                  {f.isActive ? null : <span className="rounded-md bg-unisa-gold-soft px-2 py-0.5 font-semibold text-unisa-gold-text">{t("Nonaktif, tidak dipakai AI")}</span>}
                </p>
                <p className="font-semibold">{f.question}</p>
                <p className="text-[14px] whitespace-pre-wrap text-unisa-muted">{f.answer}</p>
              </div>
              <KbItemActions kind="faq" id={f.id} isActive={f.isActive} label={f.question}>
                <FaqDialog faq={f} />
              </KbItemActions>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
