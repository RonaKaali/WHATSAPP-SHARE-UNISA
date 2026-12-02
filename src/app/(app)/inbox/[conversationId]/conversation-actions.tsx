"use client";

import { useState, useTransition } from "react";
import { Bot, CheckCheck, Hand, Headset } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/notice";
import { claimConversation, handoverToStaff, resolveConversation, returnToAi, type InboxActionResult } from "../actions";
import { useT } from "@/i18n/client";

export function ConversationActions({
  conversationId,
  mode,
  status,
  assignedTo,
  isMine,
  isAdmin,
}: {
  conversationId: string;
  mode: "ai" | "human";
  status: "open" | "resolved";
  assignedTo: string | null;
  isMine: boolean;
  isAdmin: boolean;
}) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<InboxActionResult | null>(null);
  const [handover, setHandover] = useState(false);
  const [reason, setReason] = useState("");
  const run = (action: () => Promise<InboxActionResult>) =>
    startTransition(async () => {
      setResult(await action());
      setHandover(false);
    });
  const canHandle = isMine || isAdmin;

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {!assignedTo ? (
          <Button size="sm" disabled={pending} onClick={() => run(() => claimConversation(conversationId))}>
            <Hand aria-hidden="true" /> {t("Ambil Percakapan")}</Button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-unisa-muted">
            <Headset className="size-3.5" aria-hidden="true" />
            {isMine ? t("Anda memegang Percakapan ini") : t("Dipegang {name}", { name: assignedTo })}
          </span>
        )}
        {canHandle && status === "open" && assignedTo ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => resolveConversation(conversationId))}>
            <CheckCheck aria-hidden="true" /> {t("Selesaikan")}</Button>
        ) : null}
        {canHandle && mode === "human" ? (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => returnToAi(conversationId))}>
            <Bot aria-hidden="true" /> {t("Kembalikan ke Mode AI")}</Button>
        ) : null}
        {isAdmin && mode === "ai" ? (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setHandover((v) => !v)} aria-expanded={handover}>
            <Headset aria-hidden="true" /> {t("Alihkan ke staf")}</Button>
        ) : null}
      </div>
      {handover ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => handoverToStaff(conversationId, reason));
          }}
        >
          <label htmlFor="handover-reason" className="sr-only">
            {t("Alasan pengalihan")}</label>
          <Input id="handover-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder={t("Alasan, mis. Pertanyaan biaya khusus")} className="h-8 max-w-xs" />
          <Button size="sm" type="submit" disabled={pending}>
            {t("Alihkan")}</Button>
        </form>
      ) : null}
      {result && !result.ok ? <Notice tone="error">{t(result.message)}</Notice> : null}
    </div>
  );
}
