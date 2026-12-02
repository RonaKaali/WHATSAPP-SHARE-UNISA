"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { FileText, Lock, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { Notice } from "@/components/notice";
import { fillTemplate, templateParamsError, TEMPLATE_CATEGORY_LABEL } from "@/domain/templates";
import type { TemplateOption } from "@/server/inbox/queries";
import { sendReply, sendTemplate, type InboxActionResult } from "../actions";
import { useT } from "@/i18n/client";

/**
 * Kotak balasan. Jendela Layanan terbuka: teks bebas (Enter kirim, Shift+Enter baris baru).
 * Tertutup: teks bebas nonaktif, hanya Template.
 */
export function Composer({ conversationId, windowOpen, templates }: { conversationId: string; windowOpen: boolean; templates: TemplateOption[] }) {
  const t = useT();
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"text" | "template">(windowOpen ? "text" : "template");
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [params, setParams] = useState<string[]>([]);
  const [result, setResult] = useState<InboxActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const template = templates.find((item) => item.id === templateId) ?? null;
  const values = useMemo(() => Array.from({ length: template?.variableCount ?? 0 }, (_, i) => params[i] ?? ""), [template, params]);
  const paramError = template ? templateParamsError(template.variableCount, values) : "Pilih Template.";

  const submit = () =>
    startTransition(async () => {
      const r = mode === "text" ? await sendReply(conversationId, text) : await sendTemplate(conversationId, templateId, values);
      setResult(r);
      if (r.ok) {
        if (mode === "text") setText("");
        else setParams([]);
        textarea.current?.focus();
      }
    });

  return (
    <div className="grid max-h-[55%] gap-2 overflow-y-auto border-t border-unisa-border bg-unisa-surface px-4 py-3 max-[960px]:max-h-none">
      <div role="tablist" aria-label={t("Jenis balasan")} className="flex gap-1 text-[12.5px]">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "text"}
          disabled={!windowOpen}
          onClick={() => {
            setMode("text");
            setResult(null);
          }}
          className={`rounded-full px-3 py-1 font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${mode === "text" ? "bg-unisa-mint text-unisa-accent" : "text-unisa-muted hover:bg-unisa-canvas"}`}
        >
          {t("Pesan")}</button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "template"}
          onClick={() => {
            setMode("template");
            setResult(null);
          }}
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold ${mode === "template" ? "bg-unisa-mint text-unisa-accent" : "text-unisa-muted hover:bg-unisa-canvas"}`}
        >
          <FileText className="size-3.5" aria-hidden="true" /> {t("Template|satu")}</button>
      </div>

      {mode === "text" ? (
        windowOpen ? (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) submit();
            }}
          >
            <label htmlFor="reply" className="sr-only">
              {t("Balasan")}</label>
            <textarea
              id="reply"
              ref={textarea}
              rows={2}
              maxLength={4096}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (text.trim() && !pending) submit();
                }
              }}
              placeholder={t("Tulis balasan… (Enter kirim, Shift+Enter baris baru)")}
              className="min-h-[44px] flex-1 resize-y rounded-lg border border-unisa-control bg-unisa-surface px-3 py-2 text-[14px] text-unisa-text outline-none focus-visible:border-unisa-green focus-visible:ring-2 focus-visible:ring-unisa-green/25"
            />
            <Button type="submit" disabled={pending || !text.trim()} aria-label={t("Kirim balasan")}>
              <SendHorizontal aria-hidden="true" /> {pending ? t("Mengirim…") : t("Kirim")}
            </Button>
          </form>
        ) : null
      ) : templates.length === 0 ? (
        <p className="flex items-center gap-2 text-[13px] text-unisa-muted">
          <Lock className="size-3.5" aria-hidden="true" /> {t("Belum ada Template yang bisa dipakai. Admin perlu menyinkronkan Template di menu Template.")}</p>
      ) : (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!paramError) submit();
          }}
        >
          <div className="grid gap-1">
            <label htmlFor="template" className="text-[12.5px] font-semibold">
              {t("Template|satu")}</label>
            <NativeSelect
              id="template"
              value={templateId}
              onChange={(e) => {
                setTemplateId(e.target.value);
                setParams([]);
              }}
            >
              {templates.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.category ? t(TEMPLATE_CATEGORY_LABEL[item.category] ?? item.category) : t("tanpa kategori")})
                </option>
              ))}
            </NativeSelect>
          </div>
          {values.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 max-[640px]:grid-cols-1">
              {values.map((v, i) => (
                <div key={i} className="grid gap-1">
                  <label htmlFor={`param-${i}`} className="text-[12px] font-semibold text-unisa-muted">{t("Isian {v}", { v: `{{${i + 1}}}` })}</label>
                  <Input
                    id={`param-${i}`}
                    value={v}
                    maxLength={1024}
                    onChange={(e) => {
                      const next = [...values];
                      next[i] = e.target.value;
                      setParams(next);
                    }}
                  />
                </div>
              ))}
            </div>
          ) : null}
          {template?.bodyText ? (
            <p className="rounded-xl bg-unisa-cream px-3 py-2 text-[13px] whitespace-pre-wrap">
              <span className="mb-0.5 block text-[11.5px] font-semibold text-unisa-muted">{t("Pratinjau")}</span>
              {fillTemplate(template.bodyText, values.map((v, i) => v.trim() || `{{${i + 1}}}`))}
            </p>
          ) : null}
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || Boolean(paramError)}>
              <SendHorizontal aria-hidden="true" /> {pending ? t("Mengirim…") : t("Kirim Template")}
            </Button>
          </div>
        </form>
      )}

      {result && !result.ok ? <Notice tone="error">{t(result.message)}</Notice> : null}
      {result && result.ok && result.message ? <Notice tone="info">{t(result.message)}</Notice> : null}
    </div>
  );
}
