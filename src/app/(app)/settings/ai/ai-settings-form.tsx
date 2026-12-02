"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/notice";
import { Textarea } from "@/components/textarea";
import { saveAiSettings, type AiSettingsState } from "./actions";
import { useT } from "@/i18n/client";

export type AiSettingsValues = {
  autoReplyEnabled: boolean;
  model: string;
  confidenceThreshold: number;
  styleInstructions: string;
  registrationUrl: string | null;
  stopKeywords: string[];
  stopConfirmationText: string;
  debounceSeconds: number;
  attributionDays: number;
  sendRatePerMinute: number;
  dailyRecipientWarning: number;
};

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,260px)_minmax(0,1fr)] gap-6 border-t border-unisa-border py-6 first-of-type:border-t-0 first-of-type:pt-0 max-[860px]:grid-cols-1 max-[860px]:gap-3">
      <div className="grid content-start gap-1">
        <h2 className="text-[15px] font-extrabold">{title}</h2>
        <p className="text-[13px] text-unisa-muted">{description}</p>
      </div>
      <div className="grid gap-4">{children}</div>
    </section>
  );
}

function Hint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="text-xs text-unisa-muted">
      {children}
    </p>
  );
}

export function AiSettingsForm({ values }: { values: AiSettingsValues }) {
  const t = useT();
  const [state, action, pending] = useActionState<AiSettingsState, FormData>(saveAiSettings, { result: null });
  // Setelah ditolak, form di-reset React ke defaultValue: pakai isian yang dikirim agar tidak hilang.
  const sub = state.submitted;
  const str = (key: string, fallback: string | number | null) => (sub && typeof sub[key] === "string" ? (sub[key] as string) : String(fallback ?? ""));
  const invalid = (field: string) => (state.result && !state.result.ok && state.result.field === field ? true : undefined);

  return (
    <form action={action} className="grid unisa-card p-5 max-[560px]:p-4">
      <Section title={t("Balasan AI")} description={t("AI menjawab pesan Kontak dari Knowledge Base. Bila ragu, Kontak dialihkan ke Staf CS.")}>
        <label htmlFor="auto_reply_enabled" className="flex items-start gap-3 rounded-xl border border-unisa-border p-3.5">
          <input id="auto_reply_enabled" name="auto_reply_enabled" type="checkbox" defaultChecked={sub ? sub.auto_reply_enabled === true : values.autoReplyEnabled} className="mt-0.5 size-4 accent-unisa-green-dark" />
          <span className="grid gap-0.5">
            <span className="text-[14px] font-semibold">{t("Balas otomatis dengan AI")}</span>
            <span className="text-xs text-unisa-muted">{t("Saat mati, semua pesan masuk menunggu Staf CS. Uji dulu di halaman Uji coba AI sebelum menyalakan.")}</span>
          </span>
        </label>
        <div className="grid gap-1.5">
          <Label htmlFor="model">{t("Model AI (OpenRouter)")}</Label>
          <Input id="model" name="model" defaultValue={str("model", values.model)} maxLength={120} placeholder="openai/gpt-4o-mini" autoComplete="off" spellCheck={false} aria-invalid={invalid("model")} aria-describedby="model-hint" />
          <Hint id="model-hint">{t("Salin ID model dari openrouter.ai/models. Model berbeda, biaya per pesan berbeda.")}</Hint>
        </div>
        <div className="grid max-w-[220px] gap-1.5">
          <Label htmlFor="confidence_threshold">{t("Ambang keyakinan")}</Label>
          <Input id="confidence_threshold" name="confidence_threshold" type="number" min={0} max={1} step={0.05} defaultValue={str("confidence_threshold", values.confidenceThreshold)} aria-invalid={invalid("confidence_threshold")} aria-describedby="threshold-hint" />
          <Hint id="threshold-hint">{t("0–1. Jawaban dengan keyakinan di bawah ini dialihkan ke staf. Bawaan 0,6.")}</Hint>
        </div>
      </Section>

      <Section title={t("Gaya Bahasa AI")} description={t("Sapaan, nada, dan hal yang tidak boleh dijawab. Aturan keamanan AI tetap berlaku dan tidak bisa diubah di sini.")}>
        <div className="grid gap-1.5">
          <Label htmlFor="style_instructions">{t("Petunjuk gaya")}</Label>
          <Textarea
            id="style_instructions"
            name="style_instructions"
            rows={7}
            maxLength={4000}
            defaultValue={str("style_instructions", values.styleInstructions)}
            aria-invalid={invalid("style_instructions")}
            placeholder={"mis.\n- Sapa dengan \"Kak\", akhiri dengan salam dari Tim PMB UNISA.\n- Ramah dan singkat, paling banyak 3 kalimat.\n- Jangan membandingkan UNISA dengan kampus lain."}
          />
        </div>
      </Section>

      <Section title={t("Link Pendaftaran")} description={t("Dikirim sistem saat Kontak menyatakan Minat Mendaftar. AI tidak pernah menulis link sendiri.")}>
        <div className="grid gap-1.5">
          <Label htmlFor="registration_url">{t("Alamat pendaftaran online resmi")}</Label>
          <Input id="registration_url" name="registration_url" type="url" inputMode="url" defaultValue={str("registration_url", values.registrationUrl)} maxLength={500} placeholder="https://pmb.unisa-bandung.ac.id" aria-invalid={invalid("registration_url")} aria-describedby="url-hint" />
          <Hint id="url-hint">{t("Wajib https://. Bila kosong, Kontak yang ingin mendaftar dialihkan ke staf.")}</Hint>
        </div>
      </Section>

      <Section title={t("Berhenti Berlangganan")} description={t("Kontak yang mengirim salah satu kata ini (pesan utuh) tidak dikirimi promosi lagi.")}>
        <div className="grid gap-1.5">
          <Label htmlFor="stop_keywords">{t("Kata Kunci Berhenti")}</Label>
          <Input id="stop_keywords" name="stop_keywords" defaultValue={str("stop_keywords", values.stopKeywords.join(", "))} aria-invalid={invalid("stop_keywords")} aria-describedby="stop-hint" autoComplete="off" />
          <Hint id="stop-hint">{t("Pisahkan dengan koma. Huruf besar/kecil tidak berpengaruh.")}</Hint>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="stop_confirmation_text">{t("Pesan konfirmasi")}</Label>
          <Textarea id="stop_confirmation_text" name="stop_confirmation_text" rows={3} maxLength={1000} defaultValue={str("stop_confirmation_text", values.stopConfirmationText)} aria-invalid={invalid("stop_confirmation_text")} />
        </div>
      </Section>

      <Section title={t("Pengiriman & atribusi")} description={t("Batas yang melindungi nomor WhatsApp UNISA dari pembatasan Meta.")}>
        <div className="grid grid-cols-2 gap-4 max-[560px]:grid-cols-1">
          <div className="grid content-start gap-1.5">
            <Label htmlFor="send_rate_per_minute">{t("Laju kirim Kampanye (pesan/menit)")}</Label>
            <Input id="send_rate_per_minute" name="send_rate_per_minute" type="number" min={1} max={1000} defaultValue={str("send_rate_per_minute", values.sendRatePerMinute)} aria-invalid={invalid("send_rate_per_minute")} />
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="daily_recipient_warning">{t("Peringatan batas harian penerima")}</Label>
            <Input id="daily_recipient_warning" name="daily_recipient_warning" type="number" min={1} defaultValue={str("daily_recipient_warning", values.dailyRecipientWarning)} aria-invalid={invalid("daily_recipient_warning")} aria-describedby="daily-hint" />
            <Hint id="daily-hint">{t("250 untuk nomor yang belum terverifikasi Meta.")}</Hint>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="attribution_days">{t("Masa Atribusi Kampanye (hari)")}</Label>
            <Input id="attribution_days" name="attribution_days" type="number" min={1} max={90} defaultValue={str("attribution_days", values.attributionDays)} aria-invalid={invalid("attribution_days")} aria-describedby="attr-hint" />
            <Hint id="attr-hint">{t("Balasan dalam rentang ini dihitung sebagai balasan Kampanye.")}</Hint>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="debounce_seconds">{t("Jeda gabung pesan (detik)")}</Label>
            <Input id="debounce_seconds" name="debounce_seconds" type="number" min={0} max={120} defaultValue={str("debounce_seconds", values.debounceSeconds)} aria-invalid={invalid("debounce_seconds")} aria-describedby="debounce-hint" />
            <Hint id="debounce-hint">{t("Pesan beruntun dalam jeda ini dijawab AI sekaligus.")}</Hint>
          </div>
        </div>
      </Section>

      <div className="sticky bottom-0 -mx-5 -mb-5 flex flex-wrap items-center gap-3 rounded-b-2xl border-t border-unisa-border bg-unisa-surface/95 px-5 py-4 backdrop-blur max-[560px]:-mx-4 max-[560px]:-mb-4 max-[560px]:px-4">
        <Button type="submit" disabled={pending}>
          {pending ? t("Menyimpan…") : t("Simpan pengaturan")}
        </Button>
        {state.result ? (
          state.result.ok ? (
            <span role="status" className="text-[13px] font-semibold text-unisa-accent">
              {t(state.result.message)}
            </span>
          ) : (
            <Notice tone="error" className="py-1.5">
              {t(state.result.error)}
            </Notice>
          )
        ) : null}
      </div>
    </form>
  );
}
