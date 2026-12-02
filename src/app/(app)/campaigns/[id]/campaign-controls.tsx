"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Pause, Play, RotateCcw, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CampaignStatus } from "@/domain/campaigns";
import { cancelCampaign, pauseCampaign, resumeCampaign, retryFailedRecipients, unscheduleCampaign, type CampaignActionResult } from "../send-actions";

const number = new Intl.NumberFormat("id-ID");

export function CampaignControls({ id, status, failedRetryable }: { id: string; status: CampaignStatus; failedRetryable: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<CampaignActionResult | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const run = (action: (id: string) => Promise<CampaignActionResult>) =>
    start(async () => {
      const r = await action(id);
      setResult(r);
      setConfirmCancel(false);
      if (r.ok) router.refresh();
    });

  const canRetry = failedRetryable > 0 && (status === "running" || status === "paused" || status === "completed");
  const canCancel = status === "running" || status === "paused";
  if (!canRetry && !canCancel && status !== "scheduled") return null;

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {status === "running" ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => run(pauseCampaign)}>
            <Pause aria-hidden="true" /> Jeda
          </Button>
        ) : null}
        {status === "paused" ? (
          <Button type="button" disabled={pending} onClick={() => run(resumeCampaign)}>
            <Play aria-hidden="true" /> Lanjutkan
          </Button>
        ) : null}
        {status === "scheduled" ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => run(unscheduleCampaign)}>
            <Undo2 aria-hidden="true" /> Batalkan jadwal
          </Button>
        ) : null}
        {canRetry ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => run(retryFailedRecipients)}>
            <RotateCcw aria-hidden="true" /> Kirim ulang {number.format(failedRetryable)} yang gagal sementara
          </Button>
        ) : null}
        {canCancel && !confirmCancel ? (
          <Button type="button" variant="ghost" className="text-unisa-danger" disabled={pending} onClick={() => setConfirmCancel(true)}>
            <X aria-hidden="true" /> Batalkan Kampanye
          </Button>
        ) : null}
      </div>
      {confirmCancel ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-unisa-danger/30 bg-unisa-danger-soft px-3.5 py-2.5 text-[13px]">
          <span>Penerima yang belum dikirimi tidak akan dikirimi, dan ini tidak bisa diulang. Batalkan?</span>
          <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={() => run(cancelCampaign)}>
            Ya, batalkan
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmCancel(false)}>
            Tidak
          </Button>
        </div>
      ) : null}
      {result ? (
        <p role={result.ok ? "status" : "alert"} className={`text-[13px] ${result.ok ? "text-unisa-accent" : "text-unisa-danger"}`}>
          {result.message}
        </p>
      ) : null}
    </div>
  );
}
