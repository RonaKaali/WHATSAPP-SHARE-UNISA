"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { AlertTriangle, Check, CircleDashed, Search, Send, Trash2, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { Notice } from "@/components/notice";
import { CONTACT_TYPE_LABEL } from "@/domain/contacts";
import {
  CAMPAIGN_BRIEF_MAX,
  CAMPAIGN_KIND_HINT,
  CAMPAIGN_KIND_LABEL,
  CAMPAIGN_KINDS,
  EXCLUSION_LABEL,
  FALLBACK_HINT,
  FALLBACK_SUGGESTION,
  MAPPING_SOURCE_LABEL,
  MAPPING_SOURCES,
  campaignWarnings,
  mappingErrors,
  parseVariableMapping,
  resolveParams,
  sendBlockers,
  type AudienceFilter,
  type AudienceSummary,
  type CampaignKind,
  type MappingSource,
  type SampleContact,
  type VariableMapping,
} from "@/domain/campaigns";
import { TEMPLATE_CATEGORY_LABEL, fillTemplate } from "@/domain/templates";
import type { CampaignDraft, EditorOptions, PickedContact } from "@/server/campaigns/queries";
import { SendDialog } from "./send-dialog";
import { deleteCampaignDraft, findContacts, previewAudience, saveCampaignDraft, sendCampaignTest, type ContactOption, type TestSendResult } from "./actions";
import { useFormat, useT } from "@/i18n/client";


function defaultMapping(index: number): VariableMapping {
  return index === 0 ? { source: "name", value: "", fallback: FALLBACK_SUGGESTION.name } : { source: "fixed", value: "", fallback: "" };
}

function Section({ step, title, hint, children }: { step: number; title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`step-${step}`} className="grid gap-4 unisa-card p-5 max-[860px]:p-4">
      <div className="grid gap-1">
        <h2 id={`step-${step}`} className="flex items-center gap-2.5 text-[16px] font-extrabold">
          <span className="grid size-6 place-items-center unisa-pill-dark rounded-full text-[12px]" aria-hidden="true">
            {step}
          </span>
          {title}
        </h2>
        {hint ? <p className="text-[13px] text-unisa-muted">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Pilihan yang bisa dipilih lebih dari satu (OR di dalam satu kriteria). */
function ChoiceGroup<T extends string | number>({
  legend,
  options,
  selected,
  onToggle,
  empty,
}: {
  legend: string;
  options: { value: T; label: string }[];
  selected: readonly T[];
  onToggle: (value: T) => void;
  empty: string;
}) {
  const t = useT();
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-[13px] font-semibold">
        {legend}
        {selected.length > 0 ? <span className="ml-1.5 font-normal text-unisa-muted">{t("({n} dipilih)", { n: selected.length })}</span> : <span className="ml-1.5 font-normal text-unisa-muted">{t("(semua)")}</span>}
      </legend>
      {options.length === 0 ? (
        <p className="text-[13px] text-unisa-muted">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {options.map((o) => {
            const on = selected.includes(o.value);
            return (
              <button
                key={String(o.value)}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => onToggle(o.value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] transition-colors ${
                  on ? "border-unisa-green bg-unisa-mint font-semibold text-unisa-accent" : "border-unisa-border bg-unisa-surface text-unisa-text hover:border-unisa-green/50"
                }`}
              >
                {on ? <Check className="size-3.5" aria-hidden="true" /> : null}
                {o.label}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function CampaignEditor({ draft, options }: { draft: CampaignDraft | null; options: EditorOptions }) {
  const t = useT();
  const fmt = useFormat();
  const number = { format: fmt.number };
  const router = useRouter();
  const [id, setId] = useState<string | null>(draft?.id ?? null);
  const [name, setName] = useState(draft?.name ?? "");
  const [kind, setKind] = useState<CampaignKind>(draft?.kind ?? "promosi");
  const [templateId, setTemplateId] = useState<string>(draft?.templateId ?? "");
  const template = options.templates.find((item) => item.id === templateId) ?? null;
  const [mapping, setMapping] = useState<VariableMapping[]>(() => {
    const count = template?.variableCount ?? 0;
    return draft ? parseVariableMapping(draft.variableMapping, count) : Array.from({ length: count }, (_, i) => defaultMapping(i));
  });
  const [brief, setBrief] = useState(draft?.brief ?? "");
  const [filter, setFilter] = useState<AudienceFilter>(
    draft?.filter ?? { contact_types: [], study_program_ids: [], cohort_years: [], label_ids: [], contact_ids: [] },
  );
  const [picked, setPicked] = useState<PickedContact[]>(options.pickedContacts);
  const [result, setResult] = useState<{ key: string; summary: AudienceSummary | null; error: string | null } | null>(null);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(draft?.updatedAt ?? null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  // Jumlah penerima dihitung ulang setiap jenis atau Filter Audiens berubah (ditunda 300 ms).
  const audienceKey = JSON.stringify([kind, filter]);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const r = await previewAudience(kind, filter);
      if (cancelled) return;
      setResult((prev) => ({ key: audienceKey, summary: r.ok ? r.summary : (prev?.summary ?? null), error: r.ok ? null : r.message }));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [kind, filter, audienceKey]);
  const summary = result?.summary ?? null;
  const counting = result?.key !== audienceKey;
  const countError = result?.error ?? null;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setDirty(true);
  };
  const updateFilter = (next: Partial<AudienceFilter>) => {
    setFilter((f) => ({ ...f, ...next }));
    setDirty(true);
  };

  const chooseTemplate = (nextId: string) => {
    const next = options.templates.find((item) => item.id === nextId) ?? null;
    setTemplateId(nextId);
    setMapping((old) => Array.from({ length: next?.variableCount ?? 0 }, (_, i) => old[i] ?? defaultMapping(i)));
    setDirty(true);
  };
  const setMappingAt = (i: number, change: Partial<VariableMapping>) => {
    setMapping((old) =>
      old.map((m, j) => {
        if (j !== i) return m;
        const next = { ...m, ...change };
        if (change.source && change.source !== "fixed" && m.fallback.trim() === "") next.fallback = FALLBACK_SUGGESTION[change.source];
        return next;
      }),
    );
    setDirty(true);
  };

  const errors = template ? mappingErrors(mapping, template.variableCount) : [];
  const eligible = summary?.eligible ?? 0;
  const blockers = sendBlockers({
    name,
    template: template ? { available: template.available, variableCount: template.variableCount, category: template.category } : null,
    mapping,
    eligible,
  });
  const warnings = campaignWarnings({ kind, eligible, dailyRecipientWarning: options.dailyRecipientWarning, templateCategory: template?.category ?? null });

  const sample: SampleContact | null = summary?.sample.find((s) => s.id === sampleId) ?? summary?.sample[0] ?? null;
  const previewText = useMemo(() => {
    if (!template?.bodyText) return null;
    const params = resolveParams(mapping, { name: sample?.name ?? "", studyProgram: sample?.study_program ?? null, cohortYear: sample?.cohort_year ?? null });
    return fillTemplate(template.bodyText, params.map((p, i) => (p === "" ? `{{${i + 1}}}` : p)));
  }, [template, mapping, sample]);

  const save = () =>
    startSaving(async () => {
      const r = await saveCampaignDraft({ id, name, kind, templateId: templateId || null, mapping, brief, filter });
      if (!r.ok) {
        setSaveError(r.message);
        return;
      }
      setSaveError(null);
      setSavedAt(r.savedAt);
      setDirty(false);
      if (!id) {
        setId(r.id);
        router.replace(`/campaigns/${r.id}`);
      }
    });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-6 max-[1180px]:grid-cols-1">
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Section step={1} title={t("Nama & jenis")}>
          <div className="grid gap-1.5">
            <label htmlFor="campaign-name" className="text-[13px] font-semibold">
              {t("Nama Kampanye")}</label>
            <Input id="campaign-name" value={name} maxLength={120} onChange={(e) => edit(setName)(e.target.value)} placeholder={t("mis. PMB Gelombang 2 — S1 Kebidanan")} className="h-10" />
            <p className="text-xs text-unisa-muted">{t("Hanya terlihat oleh tim. Kontak tidak melihat nama ini.")}</p>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-[13px] font-semibold">{t("Jenis")}</legend>
            <div className="grid grid-cols-2 gap-2.5 max-[640px]:grid-cols-1">
              {CAMPAIGN_KINDS.map((k) => (
                <label
                  key={k}
                  className={`grid cursor-pointer gap-1 rounded-xl border p-3.5 transition-colors ${kind === k ? "border-unisa-green bg-unisa-mint" : "border-unisa-border hover:border-unisa-green/50"}`}
                >
                  <span className="flex items-center gap-2 text-[14px] font-semibold">
                    <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => edit(setKind)(k)} className="accent-unisa-green" />
                    {t(CAMPAIGN_KIND_LABEL[k])}
                  </span>
                  <span className="pl-5 text-[12.5px] text-unisa-muted">{t(CAMPAIGN_KIND_HINT[k])}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </Section>

        <Section step={2} title={t("Template & isian")} hint={t("Template yang disetujui Meta. Setiap {{n}} diisi dari data Kontak atau teks tetap.")}>
          {options.templates.length === 0 ? (
            <Notice tone="info">
              {t("Belum ada Template yang bisa dipakai. Admin perlu membuat Template di dashboard Kirimdev, lalu menekan Sinkron sekarang di menu")}{" "}
              <Link href="/templates" className="font-semibold text-unisa-accent underline">
                {t("Template")}</Link>
              .
            </Notice>
          ) : (
            <div className="grid gap-1.5">
              <label htmlFor="template" className="text-[13px] font-semibold">
                {t("Template|satu")}</label>
              <NativeSelect id="template" value={templateId} onChange={(e) => chooseTemplate(e.target.value)}>
                <option value="">{t("Pilih Template…")}</option>
                {options.templates.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.category ? t(TEMPLATE_CATEGORY_LABEL[item.category] ?? item.category) : t("tanpa kategori")}
                    {item.available ? "" : ` (${t("tidak tersedia")})`}
                  </option>
                ))}
              </NativeSelect>
              {template?.bodyText ? <p className="rounded-xl bg-unisa-canvas px-3.5 py-2.5 text-[13px] whitespace-pre-wrap">{template.bodyText}</p> : null}
            </div>
          )}

          {template && template.variableCount > 0 ? (
            <div className="grid gap-3">
              {mapping.map((m, i) => (
                <div key={i} className="grid grid-cols-[56px_200px_minmax(0,1fr)] items-start gap-2.5 max-[720px]:grid-cols-[48px_minmax(0,1fr)]">
                  <span className="mt-2 rounded-md bg-unisa-gold-soft px-1.5 py-1 text-center font-mono text-[12.5px] font-semibold text-unisa-gold-text">{`{{${i + 1}}}`}</span>
                  <div className="grid gap-1">
                    <label htmlFor={`source-${i}`} className="sr-only">{t("Isian {v}", { v: `{{${i + 1}}}` })}</label>
                    <NativeSelect id={`source-${i}`} value={m.source} onChange={(e) => setMappingAt(i, { source: e.target.value as MappingSource })}>
                      {MAPPING_SOURCES.map((s) => (
                        <option key={s} value={s}>
                          {t(MAPPING_SOURCE_LABEL[s])}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="grid gap-1 max-[720px]:col-span-2 max-[720px]:col-start-2">
                    {m.source === "fixed" ? (
                      <>
                        <label htmlFor={`value-${i}`} className="sr-only">{t("Teks tetap untuk {v}", { v: `{{${i + 1}}}` })}</label>
                        <Input id={`value-${i}`} value={m.value} maxLength={1024} placeholder={t("Teks yang sama untuk semua penerima")} onChange={(e) => setMappingAt(i, { value: e.target.value })} aria-invalid={Boolean(errors[i])} className="h-10" />
                      </>
                    ) : (
                      <>
                        <label htmlFor={`fallback-${i}`} className="sr-only">{t("Teks pengganti untuk {v}", { v: `{{${i + 1}}}` })}</label>
                        <Input id={`fallback-${i}`} value={m.fallback} maxLength={1024} placeholder={t("Teks pengganti bila data kosong")} onChange={(e) => setMappingAt(i, { fallback: e.target.value })} aria-invalid={Boolean(errors[i])} className="h-10" />
                        <p className="text-xs text-unisa-muted">{t(FALLBACK_HINT[m.source])}</p>
                      </>
                    )}
                    {errors[i] ? <p className="text-xs text-unisa-danger">{t(errors[i])}</p> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : template ? (
            <p className="text-[13px] text-unisa-muted">{t("Template ini tidak punya variabel.")}</p>
          ) : null}
        </Section>

        <Section step={3} title={t("Filter Audiens")} hint={t("Kontak harus cocok dengan setiap kriteria yang diisi. Di dalam satu kriteria, cukup cocok salah satu pilihan.")}>
          <ChoiceGroup
            legend={t("Jenis Kontak")}
            options={(["calon_mahasiswa", "mahasiswa_baru", "unknown"] as const).map((item) => ({ value: item, label: t(CONTACT_TYPE_LABEL[item]) }))}
            selected={filter.contact_types}
            onToggle={(v) => updateFilter({ contact_types: toggle(filter.contact_types, v) })}
            empty=""
          />
          <ChoiceGroup
            legend={t("Program Studi")}
            options={options.programs.map((p) => ({ value: p.id, label: p.isActive ? p.label : `${p.label} (${t("nonaktif")})` }))}
            selected={filter.study_program_ids}
            onToggle={(v) => updateFilter({ study_program_ids: toggle(filter.study_program_ids, v) })}
            empty={t("Belum ada Program Studi.")}
          />
          <ChoiceGroup
            legend={t("Angkatan")}
            options={options.cohortYears.map((y) => ({ value: y, label: String(y) }))}
            selected={filter.cohort_years}
            onToggle={(v) => updateFilter({ cohort_years: toggle(filter.cohort_years, v) })}
            empty={t("Belum ada Kontak dengan Angkatan.")}
          />
          <ChoiceGroup
            legend={t("Label")}
            options={options.labels.map((l) => ({ value: l.id, label: l.name }))}
            selected={filter.label_ids}
            onToggle={(v) => updateFilter({ label_ids: toggle(filter.label_ids, v) })}
            empty={t("Belum ada label.")}
          />
          <ContactPicker
            picked={picked}
            onAdd={(c) => {
              if (filter.contact_ids.includes(c.id)) return;
              setPicked((p) => [...p, { id: c.id, name: c.name, phoneE164: c.phone }]);
              updateFilter({ contact_ids: [...filter.contact_ids, c.id] });
            }}
            onRemove={(cid) => {
              setPicked((p) => p.filter((x) => x.id !== cid));
              updateFilter({ contact_ids: filter.contact_ids.filter((x) => x !== cid) });
            }}
          />
        </Section>

        <Section step={4} title={t("Brief Kampanye")} hint={t("Isi singkat, tanggal penting, dan tujuan Kampanye. AI memakainya untuk memahami balasan Kontak terhadap Kampanye ini.")}>
          <div className="grid gap-1.5">
            <label htmlFor="brief" className="sr-only">
              {t("Brief Kampanye")}</label>
            <textarea
              id="brief"
              rows={5}
              maxLength={CAMPAIGN_BRIEF_MAX}
              value={brief}
              onChange={(e) => edit(setBrief)(e.target.value)}
              placeholder={t("mis. Pendaftaran gelombang 2 dibuka 1–20 Desember 2026. Fokus S1 Kebidanan dan S1 Keperawatan. Arahkan yang berminat ke Link Pendaftaran.")}
              className="min-h-[120px] resize-y rounded-xl border border-input bg-unisa-surface px-3.5 py-2.5 text-[14px] outline-none focus-visible:border-unisa-green focus-visible:ring-3 focus-visible:ring-unisa-green/15"
            />
            <p className="text-right text-xs text-unisa-muted tabular-nums">
              {brief.length}/{CAMPAIGN_BRIEF_MAX}
            </p>
          </div>
        </Section>
      </form>

      <aside aria-label={t("Ringkasan Kampanye")} className="sticky top-6 grid gap-4 max-[1180px]:static">
        <section className="unisa-mesh unisa-mesh-panel grid gap-3 rounded-2xl p-5" aria-live="polite">
          <p className="flex items-center gap-2 text-[13px] text-white/75">
            <Users className="size-4" aria-hidden="true" /> {t("Penerima")}</p>
          <p className={`text-[44px] leading-none font-bold tabular-nums text-unisa-lime transition-opacity ${counting ? "opacity-50" : ""}`}>
            {summary ? number.format(summary.eligible) : "…"}
          </p>
          {countError ? <p className="text-[13px] text-unisa-pink">{t(countError)}</p> : null}
          {summary && (summary.excluded.opted_out > 0 || summary.excluded.no_consent > 0) ? (
            <div className="grid gap-1 border-t border-white/15 pt-3 text-[13px]">
              <p className="text-white/75">{t("Dikecualikan dari {n} Kontak yang cocok:", { n: number.format(summary.matched) })}</p>
              <dl className="grid gap-1">
              {(["no_consent", "opted_out"] as const).map((k) =>
                summary.excluded[k] > 0 ? (
                  <div key={k} className="flex justify-between gap-3">
                    <dt>{t(EXCLUSION_LABEL[k])}</dt>
                    <dd className="font-semibold tabular-nums">{number.format(summary.excluded[k])}</dd>
                  </div>
                ) : null,
              )}
              </dl>
            </div>
          ) : summary ? (
            <p className="text-[13px] text-white/75">{t("Semua {n} Kontak yang cocok bisa menerima.", { n: number.format(summary.matched) })}</p>
          ) : null}
        </section>

        <section className="grid gap-3 unisa-card p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[14px] font-extrabold">{t("Pratinjau pesan")}</h2>
            {summary && summary.sample.length > 1 ? (
              <>
                <label htmlFor="sample" className="sr-only">
                  {t("Kontak contoh")}</label>
                <NativeSelect id="sample" value={sample?.id ?? ""} onChange={(e) => setSampleId(e.target.value)} className="h-8 w-auto max-w-[180px] text-[12.5px]">
                  {summary.sample.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name || t("Tanpa nama")}
                    </option>
                  ))}
                </NativeSelect>
              </>
            ) : null}
          </div>
          {previewText ? (
            <div className="rounded-xl bg-unisa-chat p-3">
              <p className="max-w-[92%] rounded-xl rounded-tl-sm bg-unisa-surface px-3 py-2 text-[13.5px] leading-snug whitespace-pre-wrap shadow-xs">{previewText}</p>
            </div>
          ) : (
            <p className="text-[13px] text-unisa-muted">{t("Pilih Template untuk melihat pratinjau.")}</p>
          )}
          {previewText ? (
            <p className="text-xs text-unisa-muted">
              {sample ? t("Untuk {who}.", { who: `${sample.name || t("Kontak tanpa nama")}${sample.study_program ? `, ${sample.study_program}` : ""}` }) : t("Belum ada penerima: isian memakai teks pengganti.")}
            </p>
          ) : null}
        </section>

        {warnings.length > 0 ? (
          <section className="grid gap-2 rounded-2xl border border-unisa-gold/50 bg-unisa-gold-soft p-4" aria-label={t("Peringatan")}>
            {warnings.map((w) => (
              <p key={w} className="flex gap-2 text-[13px] text-unisa-gold-text">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {t(w)}
              </p>
            ))}
          </section>
        ) : null}

        <section className="grid gap-3 unisa-card p-5">
          <h2 className="text-[14px] font-extrabold">{t("Kesiapan kirim")}</h2>
          {blockers.length === 0 ? (
            <p className="flex items-center gap-2 text-[13px] font-semibold text-unisa-accent">
              <Check className="size-4" aria-hidden="true" /> {t("Semua syarat terpenuhi.")}</p>
          ) : (
            <ul className="grid gap-1.5">
              {blockers.map((b) => (
                <li key={b} className="flex gap-2 text-[13px] text-unisa-muted">
                  <CircleDashed className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {t(b)}
                </li>
              ))}
            </ul>
          )}
          <SendDialog
            campaignId={id}
            campaignName={name.trim() || t("Kampanye ini")}
            recipients={summary?.eligible ?? null}
            disabledReason={
              !id
                ? "Simpan draft dulu."
                : dirty
                  ? "Simpan perubahan dulu sebelum mengirim."
                  : blockers.length > 0
                    ? "Lengkapi syarat di atas dulu."
                    : summary && summary.eligible === 0
                      ? "Belum ada penerima."
                      : null
            }
          />

          <div className="flex flex-wrap items-center gap-2 border-t border-unisa-border pt-3">
            <Button type="button" onClick={save} disabled={saving}>
              {saving ? t("Menyimpan…") : t("Simpan draft")}
            </Button>
            <span className="text-xs text-unisa-muted" role="status">
              {dirty ? t("Ada perubahan belum disimpan") : savedAt ? t("Tersimpan {waktu} WIB", { waktu: fmt.date(savedAt, "time") }) : ""}
            </span>
          </div>
          {saveError ? <Notice tone="error">{t(saveError)}</Notice> : null}
        </section>

        <TestSend campaignId={id} dirty={dirty} defaultNumbers={draft?.testNumbers ?? []} sampleContactId={sample?.id ?? null} ready={Boolean(template && template.available && errors.every((e) => e === null))} />

        {id ? <DeleteDraft id={id} /> : null}
      </aside>
    </div>
  );
}

function ContactPicker({ picked, onAdd, onRemove }: { picked: PickedContact[]; onAdd: (c: ContactOption) => void; onRemove: (id: string) => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; items: ContactOption[] }>({ query: "", items: [] });
  useEffect(() => {
    if (query.trim().length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const items = await findContacts(query);
      if (!cancelled) setFound({ query, items });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);
  const results = query.trim().length >= 2 && found.query === query ? found.items : [];

  return (
    <div className="grid gap-2">
      <label htmlFor="pick-contact" className="text-[13px] font-semibold">
        {t("Kontak tertentu")}
        <span className="ml-1.5 font-normal text-unisa-muted">{picked.length > 0 ? t("({n} dipilih: hanya Kontak ini)", { n: picked.length }) : t("(opsional)")}</span>
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-unisa-muted" aria-hidden="true" />
        <Input id="pick-contact" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Cari nama atau nomor, mis. untuk uji ke tim sendiri")} className="h-10 pl-9" autoComplete="off" />
      </div>
      {results.length > 0 ? (
        <ul className="grid divide-y divide-unisa-border overflow-hidden rounded-xl border border-unisa-border">
          {results.map((r) => {
            const already = picked.some((p) => p.id === r.id);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  disabled={already}
                  onClick={() => {
                    onAdd(r);
                    setQuery("");
                  }}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-[13px] hover:bg-unisa-canvas disabled:opacity-50"
                >
                  <span className="truncate font-semibold">{r.name || t("Tanpa nama")}</span>
                  <span className="text-unisa-muted tabular-nums">{already ? t("Sudah dipilih") : r.phone}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {picked.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {picked.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-unisa-mint py-1 pr-1 pl-3 text-[12.5px] font-semibold text-unisa-accent">
              {p.name || p.phoneE164}
              <button type="button" onClick={() => onRemove(p.id)} className="grid size-5 place-items-center rounded-full hover:bg-unisa-surface" aria-label={t("Hapus {name} dari pilihan", { name: p.name || p.phoneE164 })}>
                <X className="size-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function TestSend({ campaignId, dirty, defaultNumbers, sampleContactId, ready }: { campaignId: string | null; dirty: boolean; defaultNumbers: string[]; sampleContactId: string | null; ready: boolean }) {
  const t = useT();
  const [numbers, setNumbers] = useState(defaultNumbers.join(", "));
  const [result, setResult] = useState<TestSendResult | null>(null);
  const [pending, start] = useTransition();
  const disabledReason = !campaignId || dirty ? "Simpan draft dulu." : !ready ? "Pilih Template dan lengkapi isiannya dulu." : null;
  return (
    <section className="grid gap-3 unisa-card p-5">
      <div className="grid gap-1">
        <h2 className="text-[14px] font-extrabold">{t("Kirim Uji")}</h2>
        <p className="text-[12.5px] text-unisa-muted">{t("Kirim Template ini ke 1–5 nomor internal untuk melihat tampilannya di WhatsApp. Tidak dihitung sebagai pengiriman Kampanye.")}</p>
      </div>
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!campaignId) return;
          start(async () => setResult(await sendCampaignTest(campaignId, numbers, sampleContactId)));
        }}
      >
        <label htmlFor="test-numbers" className="text-[13px] font-semibold">
          {t("Nomor WhatsApp internal")}</label>
        <Input id="test-numbers" value={numbers} onChange={(e) => setNumbers(e.target.value)} placeholder={t("0812…, 0813… (pisahkan dengan koma)")} className="h-10" />
        <Button type="submit" variant="outline" disabled={pending || Boolean(disabledReason) || numbers.trim() === ""}>
          <Send aria-hidden="true" /> {pending ? t("Mengirim…") : t("Kirim Uji")}
        </Button>
        {disabledReason ? <p className="text-xs text-unisa-muted">{t(disabledReason)}</p> : null}
      </form>
      {result && !result.ok ? <Notice tone="error">{t(result.message)}</Notice> : null}
      {result && result.ok ? (
        <ul className="grid gap-1.5" aria-label={t("Hasil Kirim Uji")}>
          {result.results.map((r) => (
            <li key={r.phone} className={`flex flex-wrap justify-between gap-x-3 rounded-lg px-3 py-2 text-[13px] ${r.ok ? "bg-unisa-mint text-unisa-accent" : "bg-unisa-danger-soft text-unisa-danger"}`}>
              <span className="font-semibold tabular-nums">{r.phone}</span>
              <span>{t(r.message)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function DeleteDraft({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-2 px-1">
      {!confirm ? (
        <button type="button" onClick={() => setConfirm(true)} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-unisa-danger hover:underline">
          <Trash2 className="size-3.5" aria-hidden="true" /> {t("Hapus draft")}</button>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span>{t("Hapus draft ini?")}</span>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await deleteCampaignDraft(id);
                if (r.ok) router.push("/campaigns?dihapus=1");
                else setError(r.message ?? "Draft gagal dihapus.");
              })
            }
          >
            {t("Ya, hapus")}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirm(false)}>
            {t("Batal")}</Button>
        </div>
      )}
      {error ? <p className="text-[13px] text-unisa-danger">{t(error)}</p> : null}
    </div>
  );
}
