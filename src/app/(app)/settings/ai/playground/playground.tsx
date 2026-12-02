"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { RotateCcw, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/native-select";
import { Textarea } from "@/components/textarea";
import { CONTACT_TYPES, CONTACT_TYPE_LABEL, type ContactType } from "@/domain/contacts";
import { AI_INTENT_LABEL, formatCost } from "@/domain/ai";
import { findPlaygroundContacts, runPlayground, type PlaygroundContact, type PlaygroundResult } from "./actions";
import { useFormat, useLocale, useT } from "@/i18n/client";
import { intlLocale } from "@/i18n/translate";

type Turn = { id: number; message: string; result: PlaygroundResult | null };
type Option = { id: string; label: string };


/** Teks yang benar-benar akan dikirim ke Kontak untuk hasil ini (null: tidak ada yang dikirim). */
function outgoingText(r: PlaygroundResult): string | null {
  if (!r.decision) return null;
  if (r.decision.kind === "reply") return r.decision.text;
  if (r.decision.kind === "handover") return r.decision.notice;
  return null;
}

function DecisionLabel({ r }: { r: PlaygroundResult }) {
  const t = useT();
  const d = r.decision;
  if (!d) return <span className="font-semibold text-unisa-danger">{t("Tidak dijalankan")}</span>;
  if (d.kind === "reply") return <span className="font-semibold text-unisa-accent">{t("AI membalas")}</span>;
  if (d.kind === "opt_out") return <span className="font-semibold text-unisa-gold-text">{t("Berhenti Berlangganan")}</span>;
  return (
    <span className="font-semibold text-unisa-gold-text">
      {t("Alihkan ke staf")} <span className="font-normal text-unisa-muted">· {t(d.reason)}</span>
    </span>
  );
}

function ResultDetails({ r }: { r: PlaygroundResult }) {
  const t = useT();
  const fmt = useFormat();
  const number = { format: fmt.number };
  const locale = useLocale();
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-xl border border-unisa-border bg-unisa-surface px-3.5 py-2.5 text-[12.5px]">
      <dt className="text-unisa-muted">{t("Keputusan")}</dt>
      <dd>
        <DecisionLabel r={r} />
      </dd>
      {r.ok ? (
        <>
          <dt className="text-unisa-muted">{t("Klasifikasi")}</dt>
          <dd>
            {t(AI_INTENT_LABEL[r.intent])} · {t("keyakinan")} <span className="tabular-nums">{r.confidence.toFixed(2)}</span>
          </dd>
          <dt className="text-unisa-muted">{t("Token")}</dt>
          <dd className="tabular-nums">
            {t("{in} masuk · {out} keluar", { in: number.format(r.promptTokens), out: number.format(r.completionTokens) })}
          </dd>
          <dt className="text-unisa-muted">{t("Biaya")}</dt>
          <dd className="tabular-nums">{formatCost(r.cost)}</dd>
          <dt className="text-unisa-muted">{t("Waktu")}</dt>
          <dd className="tabular-nums">
            {r.latencyMs < 1000 ? t("{n} md", { n: r.latencyMs }) : t("{n} detik", { n: (r.latencyMs / 1000).toLocaleString(intlLocale(locale), { maximumFractionDigits: 1 }) })} · {r.model}
          </dd>
          {r.decision.kind === "handover" && r.aiReply ? (
            <>
              <dt className="text-unisa-muted">{t("Draf AI")}</dt>
              <dd className="text-unisa-muted">{r.aiReply}</dd>
            </>
          ) : null}
        </>
      ) : (
        <>
          <dt className="text-unisa-muted">{t("Error")}</dt>
          <dd className="text-unisa-danger">{t(r.error)}</dd>
        </>
      )}
    </dl>
  );
}

export function Playground({ programs, campaigns, ready }: { programs: Option[]; campaigns: Option[]; ready: { ok: boolean; message: string } }) {
  const t = useT();
  const [name, setName] = useState("Ayu");
  const [type, setType] = useState<ContactType>("calon_mahasiswa");
  const [programId, setProgramId] = useState("");
  const [cohort, setCohort] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [message, setMessage] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, start] = useTransition();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<PlaygroundContact[]>([]);
  const nextId = useRef(1);
  const endRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (query.trim().length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const items = await findPlaygroundContacts(query);
      if (!cancelled) setFound(items);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    // Badan blok: scrollIntoView di Chrome baru mengembalikan Promise, dan efek tidak boleh mengembalikan selain fungsi.
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);

  const pickContact = (c: PlaygroundContact) => {
    setName(c.name);
    setType(c.type);
    setProgramId(c.studyProgramId ?? "");
    setCohort(c.cohortYear ? String(c.cohortYear) : "");
    setQuery("");
    setFound([]);
  };

  const send = () => {
    const text = message.trim();
    if (!text || pending) return;
    const id = nextId.current++;
    const history = turns.flatMap((turn) => {
      const out = turn.result ? outgoingText(turn.result) : null;
      return [{ from: "contact" as const, text: turn.message }, ...(out ? [{ from: "unisa" as const, text: out }] : [])];
    });
    setTurns((all) => [...all, { id, message: text, result: null }]);
    setMessage("");
    start(async () => {
      const cohortYear = Number.parseInt(cohort, 10);
      const result = await runPlayground({
        contact: { name, type, studyProgramId: programId || null, cohortYear: Number.isFinite(cohortYear) ? cohortYear : null },
        campaignId: campaignId || null,
        history,
        message: text,
      });
      setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, result } : turn)));
    });
  };

  return (
    <div className="grid grid-cols-[320px_minmax(0,1fr)] items-start gap-5 max-[1100px]:grid-cols-1">
      <aside className="grid gap-4 unisa-card p-5" aria-label={t("Pengaturan uji coba")}>
        <h2 className="text-[14px] font-extrabold">{t("Sebagai Kontak")}</h2>
        <div className="grid gap-1.5">
          <Label htmlFor="pg-search">{t("Pakai data Kontak (opsional)")}</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-unisa-muted" aria-hidden="true" />
            <Input id="pg-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Cari nama atau nomor")} className="pl-9" autoComplete="off" />
          </div>
          {query.trim().length >= 2 && found.length > 0 ? (
            <ul className="grid overflow-hidden rounded-xl border border-unisa-border" aria-label={t("Hasil pencarian Kontak")}>
              {found.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => pickContact(c)} className="w-full px-3 py-2 text-left text-[13px] hover:bg-unisa-canvas">
                    {c.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pg-name">{t("Nama")}</Label>
          <Input id="pg-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pg-type">{t("Jenis")}</Label>
          <NativeSelect id="pg-type" value={type} onChange={(e) => setType(e.target.value as ContactType)}>
            {CONTACT_TYPES.map((ct) => (
              <option key={ct} value={ct}>
                {t(CONTACT_TYPE_LABEL[ct])}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pg-program">{t("Program Studi")}</Label>
          <NativeSelect id="pg-program" value={programId} onChange={(e) => setProgramId(e.target.value)}>
            <option value="">{t("Tidak diketahui")}</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pg-cohort">{t("Angkatan")}</Label>
          <Input id="pg-cohort" inputMode="numeric" value={cohort} onChange={(e) => setCohort(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder={t("Tidak diketahui")} />
        </div>
        <div className="grid gap-1.5 border-t border-unisa-border pt-4">
          <Label htmlFor="pg-campaign">{t("Konteks Kampanye")}</Label>
          <NativeSelect id="pg-campaign" value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
            <option value="">{t("Tanpa Kampanye")}</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
          <p className="text-xs text-unisa-muted">{t("AI memakai Brief dan isi pesan Kampanye ini, seolah Kontak sedang membalasnya.")}</p>
        </div>
      </aside>

      <section className="grid min-h-[560px] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden unisa-card" aria-label={t("Percakapan uji coba")}>
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-unisa-border px-5 py-3">
          <p className="text-[13px] text-unisa-muted">{t("Tidak ada pesan WhatsApp yang dikirim. Setiap percobaan dicatat sebagai uji coba di catatan biaya AI.")}</p>
          <Button type="button" variant="ghost" size="sm" onClick={() => setTurns([])} disabled={turns.length === 0 || pending}>
            <RotateCcw aria-hidden="true" /> {t("Mulai ulang")}</Button>
        </header>

        <ol className="grid content-start gap-4 overflow-y-auto bg-unisa-chat px-5 py-5" aria-live="polite">
          {turns.length === 0 ? (
            <li className="mx-auto max-w-[44ch] rounded-xl bg-unisa-surface/80 px-4 py-3 text-center text-[13px] text-unisa-muted">
              {ready.ok ? t("Tulis pesan seperti yang akan dikirim calon mahasiswa, mis. \"Biaya kuliah keperawatan berapa?\" atau \"Saya mau daftar\".") : ready.message}
            </li>
          ) : null}
          {turns.map((turn) => {
            const out = turn.result ? outgoingText(turn.result) : null;
            return (
              <li key={turn.id} className="grid gap-2">
                <p className="max-w-[80%] justify-self-start rounded-2xl rounded-tl-md bg-unisa-surface px-3.5 py-2 text-[14px] whitespace-pre-wrap shadow-xs">{turn.message}</p>
                {turn.result === null ? (
                  <p className="justify-self-end rounded-2xl bg-unisa-surface/70 px-3.5 py-2 text-[13px] text-unisa-muted">{t("AI sedang menjawab…")}</p>
                ) : (
                  <div className="grid max-w-[min(560px,85%)] gap-2 justify-self-end">
                    {out ? <p className="rounded-2xl rounded-tr-md bg-unisa-green-dark px-3.5 py-2 text-[14px] whitespace-pre-wrap text-white shadow-xs">{out}</p> : null}
                    <ResultDetails r={turn.result} />
                  </div>
                )}
              </li>
            );
          })}
          <li ref={endRef} aria-hidden="true" />
        </ol>

        <form
          className="flex items-end gap-2 border-t border-unisa-border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label htmlFor="pg-message" className="sr-only">
            {t("Pesan sebagai Kontak")}</label>
          <Textarea
            id="pg-message"
            rows={2}
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={t("Tulis pesan sebagai Kontak…")}
            className="min-h-[44px]"
            disabled={!ready.ok}
          />
          <Button type="submit" disabled={pending || !ready.ok || message.trim() === ""}>
            <Send aria-hidden="true" /> {t("Kirim")}</Button>
        </form>
      </section>
    </div>
  );
}
