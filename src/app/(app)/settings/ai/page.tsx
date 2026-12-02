import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { AiSettingsForm } from "./ai-settings-form";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Pengaturan AI")} — UNISA WhatsApp Hub` };
}

export default async function AiSettingsPage() {
  const t = await getT();
  await requireAdmin();
  const supabase = await createClient();
  const { data: s, error } = await supabase.schema("sistem").from("ai_settings").select("*").single();
  if (error || !s) throw new Error("Pengaturan AI gagal dimuat.");
  const hasKey = Boolean(process.env.OPENROUTER_API_KEY?.trim());

  return (
    <>
      <PageHeader
        title={t("Pengaturan AI")}
        description={t("Cara AI menjawab Kontak di WhatsApp. Isi jawabannya diatur di Knowledge Base.")}
        actions={
          <Link href="/settings/ai/playground" className={buttonVariants({ variant: "outline" })}>
            <FlaskConical aria-hidden="true" /> {t("Uji coba AI")}</Link>
        }
      />
      <dl className="flex flex-wrap gap-x-6 gap-y-2 unisa-card px-5 py-3.5 text-[13px]">
        <div className="flex gap-2">
          <dt className="text-unisa-muted">OpenRouter</dt>
          <dd className={`font-semibold ${hasKey ? "text-unisa-accent" : "text-unisa-gold-text"}`}>{hasKey ? t("API key terpasang") : t("API key belum dipasang")}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-unisa-muted">{t("Model")}</dt>
          <dd className="font-semibold">{s.model || t("Belum dipilih")}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-unisa-muted">{t("Balas otomatis")}</dt>
          <dd className="font-semibold">{s.auto_reply_enabled ? t("Nyala") : t("Mati")}</dd>
        </div>
      </dl>
      <AiSettingsForm
        values={{
          autoReplyEnabled: s.auto_reply_enabled,
          model: s.model,
          confidenceThreshold: Number(s.confidence_threshold),
          styleInstructions: s.style_instructions,
          registrationUrl: s.registration_url,
          stopKeywords: s.stop_keywords,
          stopConfirmationText: s.stop_confirmation_text,
          debounceSeconds: s.debounce_seconds,
          attributionDays: s.attribution_days,
          sendRatePerMinute: s.send_rate_per_minute,
          dailyRecipientWarning: s.daily_recipient_warning,
        }}
      />
    </>
  );
}
