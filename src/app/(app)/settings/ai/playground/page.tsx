import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { PageHeader } from "@/components/page-header";
import { CAMPAIGN_KIND_LABEL, CAMPAIGN_STATUS_LABEL, asCampaignKind, asCampaignStatus } from "@/domain/campaigns";
import { Playground } from "./playground";

export const metadata: Metadata = { title: "Uji coba AI — UNISA WhatsApp Hub" };

export default async function PlaygroundPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [programs, campaigns, settings, faqs, notes] = await Promise.all([
    supabase.schema("kontak").from("study_programs").select("id, name, level").eq("is_active", true).order("level").order("name"),
    supabase.schema("kampanye").from("campaigns").select("id, name, kind, status").order("updated_at", { ascending: false }).limit(100),
    supabase.schema("sistem").from("ai_settings").select("model, registration_url").single(),
    supabase.schema("sistem").from("faqs").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.schema("sistem").from("knowledge_notes").select("id", { count: "exact", head: true }).eq("is_active", true),
  ]);
  const hasKey = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const model = settings.data?.model ?? "";
  const ready = !hasKey
    ? { ok: false, message: "API key OpenRouter belum dipasang, jadi AI belum bisa diuji. Knowledge Base dan pengaturan tetap bisa disiapkan." }
    : !model
      ? { ok: false, message: "Pilih model AI di Pengaturan AI dulu." }
      : { ok: true, message: "" };

  return (
    <>
      <PageHeader
        title="Uji coba AI"
        back={{ href: "/settings/ai", label: "Pengaturan AI" }}
        description="Coba jawaban AI dengan Knowledge Base dan pengaturan saat ini, tanpa mengirim WhatsApp."
      />
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
        <div className="flex gap-2">
          <dt className="text-unisa-muted">Model</dt>
          <dd className="font-semibold">{model || "Belum dipilih"}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-unisa-muted">Knowledge Base aktif</dt>
          <dd className="font-semibold">
            <Link href="/knowledge/faq" className="hover:underline">
              {faqs.count ?? 0} FAQ
            </Link>
            {" · "}
            <Link href="/knowledge/catatan" className="hover:underline">
              {notes.count ?? 0} catatan
            </Link>
            {" · "}
            <Link href="/knowledge" className="hover:underline">
              {programs.data?.length ?? 0} Program Studi
            </Link>
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-unisa-muted">Link Pendaftaran</dt>
          <dd className="font-semibold">{settings.data?.registration_url ? "Sudah diatur" : "Belum diatur"}</dd>
        </div>
      </dl>
      <Playground
        ready={ready}
        programs={(programs.data ?? []).map((p) => ({ id: p.id, label: `${p.level} ${p.name}` }))}
        campaigns={(campaigns.data ?? []).map((c) => ({ id: c.id, label: `${c.name} (${CAMPAIGN_KIND_LABEL[asCampaignKind(c.kind)]}, ${CAMPAIGN_STATUS_LABEL[asCampaignStatus(c.status)].toLowerCase()})` }))}
      />
    </>
  );
}
