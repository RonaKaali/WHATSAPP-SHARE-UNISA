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

type Turn = { id: number; message: string; result: PlaygroundResult | null };
type Option = { id: string; label: string };

const number = new Intl.NumberFormat("id-ID");

/** Teks yang benar-benar akan dikirim ke Kontak untuk hasil ini (null: tidak ada yang dikirim). */
function outgoingText(r: PlaygroundResult): string | null {
  if (!r.decision) return null;
  if (r.decision.kind === "reply") return r.decision.text;
  if (r.decision.kind === "handover") return r.decision.notice;
  return null;
}

function DecisionLabel({ r }: { r: PlaygroundResult }) {
  const d = r.decision;
  if (!d) return <span className="font-semibold text-unisa-danger">Tidak dijalankan</span>;
  if (d.kind === "reply") return <span className="font-semibold text-unisa-green-dark">AI membalas</span>;
  if (d.kind === "opt_out") return <span className="font-semibold text-[#8a6d14]">Berhenti Berlangganan</span>;
  return (
    <span className="font-semibold text-[#8a6d14]">
      Alihkan ke staf <span className="font-normal text-unisa-muted">· {d.reason}</span>
    </span>
  );
}

function ResultDetails({ r }: { r: PlaygroundResult }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-xl border border-unisa-border bg-white px-3.5 py-2.5 text-[12.5px]">
      <dt className="text-unisa-muted">Keputusan</dt>
      <dd>
        <DecisionLabel r={r} />
      </dd>
      {r.ok ? (
        <>
          <dt className="text-unisa-muted">Klasifikasi</dt>
          <dd>
            {AI_INTENT_LABEL[r.intent]} · keyakinan <span className="tabular-nums">{r.confidence.toFixed(2)}</span>
          </dd>
          <dt className="text-unisa-muted">Token</dt>
          <dd className="tabular-nums">
            {number.format(r.promptTokens)} masuk · {number.format(r.completionTokens)} keluar
          </dd>
          <dt className="text-unisa-muted">Biaya</dt>
          <dd className="tabular-nums">{formatCost(r.cost)}</dd>
          <dt className="text-unisa-muted">Waktu</dt>
          <dd className="tabular-nums">
            {r.latencyMs < 1000 ? `${r.latencyMs} md` : `${(r.latencyMs / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} detik`} · {r.model}
          </dd>
          {r.decision.kind === "handover" && r.aiReply ? (
            <>
              <dt className="text-unisa-muted">Draf AI</dt>
              <dd className="text-unisa-muted">{r.aiReply}</dd>
            </>
          ) : null}
        </>
      ) : (
        <>
          <dt className="text-unisa-muted">Error</dt>
          <dd className="text-unisa-danger">{r.error}</dd>
        </>
      )}
    </dl>
  );
}

export function Playground({ programs, campaigns, ready }: { programs: Option[]; campaigns: Option[]; ready: { ok: boolean; message: string } }) {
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
    const t = setTimeout(async () => {
      const items = await findPlaygroundContacts(query);
      if (!cancelled) setFound(items);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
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
    const history = turns.flatMap((t) => {
      const out = t.result ? outgoingText(t.result) : null;
      return [{ from: "contact" as const, text: t.message }, ...(out ? [{ from: "unisa" as const, text: out }] : [])];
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
      setTurns((all) => all.map((t) => (t.id === id ? { ...t, result } : t)));
    });
  };

  return (
    <div className="grid grid-cols-[320px_minmax(0,1fr)] items-start gap-5 max-[1100px]:grid-cols-1">
      <aside className="grid gap-4 rounded-2xl border border-unisa-border bg-white p-5" aria-label="Pengaturan uji coba">
        <h2 className="text-[14px] font-bold">Sebagai Kontak</h2>
        <div className="grid gap-1.5">
          <Label htmlFor="pg-search">Pakai data Kontak (opsional)</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-unisa-muted" aria-hidden="true" />
            <Input id="pg-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama atau nomor" className="pl-9" autoComplete="off" />
          </div>
          {query.trim().length >= 2 && found.length > 0 ? (
            <ul className="grid overflow-hidden rounded-xl border border-unisa-border" aria-label="Hasil pencarian Kontak">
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
          <Label htmlFor="pg-name">Nama</Label>
          <Input id="pg-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pg-type">Jenis</Label>
          <NativeSelect id="pg-type" value={type} onChange={(e) => setType(e.target.value as ContactType)}>
            {CONTACT_TYPES.map((t) => (
              <option key={t} value={t}>
                {CONTACT_TYPE_LABEL[t]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pg-program">Program Studi</Label>
          <NativeSelect id="pg-program" value={programId} onChange={(e) => setProgramId(e.target.value)}>
            <option value="">Tidak diketahui</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pg-cohort">Angkatan</Label>
          <Input id="pg-cohort" inputMode="numeric" value={cohort} onChange={(e) => setCohort(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Tidak diketahui" />
        </div>
        <div className="grid gap-1.5 border-t border-unisa-border pt-4">
          <Label htmlFor="pg-campaign">Konteks Kampanye</Label>
          <NativeSelect id="pg-campaign" value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
            <option value="">Tanpa Kampanye</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
          <p className="text-xs text-unisa-muted">AI memakai Brief dan isi pesan Kampanye ini, seolah Kontak sedang membalasnya.</p>
        </div>
      </aside>

      <section className="grid min-h-[560px] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-2xl border border-unisa-border bg-white" aria-label="Percakapan uji coba">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-unisa-border px-5 py-3">
          <p className="text-[13px] text-unisa-muted">Tidak ada pesan WhatsApp yang dikirim. Setiap percobaan dicatat sebagai uji coba di catatan biaya AI.</p>
          <Button type="button" variant="ghost" size="sm" onClick={() => setTurns([])} disabled={turns.length === 0 || pending}>
            <RotateCcw aria-hidden="true" /> Mulai ulang
          </Button>
        </header>

        <ol className="grid content-start gap-4 overflow-y-auto bg-[#efe7de] px-5 py-5" aria-live="polite">
          {turns.length === 0 ? (
            <li className="mx-auto max-w-[44ch] rounded-xl bg-white/80 px-4 py-3 text-center text-[13px] text-unisa-muted">
              {ready.ok ? "Tulis pesan seperti yang akan dikirim calon mahasiswa, mis. \"Biaya kuliah keperawatan berapa?\" atau \"Saya mau daftar\"." : ready.message}
            </li>
          ) : null}
          {turns.map((t) => {
            const out = t.result ? outgoingText(t.result) : null;
            return (
              <li key={t.id} className="grid gap-2">
                <p className="max-w-[80%] justify-self-start rounded-2xl rounded-tl-md bg-white px-3.5 py-2 text-[14px] whitespace-pre-wrap shadow-xs">{t.message}</p>
                {t.result === null ? (
                  <p className="justify-self-end rounded-2xl bg-white/70 px-3.5 py-2 text-[13px] text-unisa-muted">AI sedang menjawab…</p>
                ) : (
                  <div className="grid max-w-[min(560px,85%)] gap-2 justify-self-end">
                    {out ? <p className="rounded-2xl rounded-tr-md bg-unisa-green-dark px-3.5 py-2 text-[14px] whitespace-pre-wrap text-white shadow-xs">{out}</p> : null}
                    <ResultDetails r={t.result} />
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
            Pesan sebagai Kontak
          </label>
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
            placeholder="Tulis pesan sebagai Kontak…"
            className="min-h-[44px]"
            disabled={!ready.ok}
          />
          <Button type="submit" disabled={pending || !ready.ok || message.trim() === ""}>
            <Send aria-hidden="true" /> Kirim
          </Button>
        </form>
      </section>
    </div>
  );
}
