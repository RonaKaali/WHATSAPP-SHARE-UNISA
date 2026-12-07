"use client";

import { useActionState, useState, useTransition } from "react";
import { PlugZap, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/notice";
import { useT } from "@/i18n/client";
import { reprocessWebhookEvent, saveWebhookAlertHours, testKirimdev, testOpenRouter, type ActionResult } from "./actions";

export function TestKeyButton({ target }: { target: "kirimdev" | "openrouter" }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  return (
    <div className="grid gap-2">
      <Button
        variant="outline"
        className="w-fit"
        disabled={pending}
        onClick={() => startTransition(async () => setResult(await (target === "kirimdev" ? testKirimdev() : testOpenRouter())))}
      >
        <PlugZap aria-hidden="true" /> {pending ? t("Menguji…") : t("Uji API key")}
      </Button>
      {result ? <Notice tone={result.ok ? "success" : "error"}>{t(result.message, result.vars)}</Notice> : null}
    </div>
  );
}

export function ReprocessButton({ id }: { id: number }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  if (result?.ok) return <span className="text-xs font-semibold text-unisa-accent">{t("Dijadwalkan ulang")}</span>;
  return (
    <span className="grid justify-items-start gap-1">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => startTransition(async () => setResult(await reprocessWebhookEvent(id)))}>
        <RotateCcw aria-hidden="true" /> {t("Proses ulang")}
      </Button>
      {result && !result.ok ? <span role="alert" className="text-xs text-unisa-danger">{t(result.message)}</span> : null}
    </span>
  );
}

export function AlertHoursForm({ value }: { value: number }) {
  const t = useT();
  const [state, action, pending] = useActionState(saveWebhookAlertHours, null);
  return (
    <form action={action} className="grid gap-2">
      <Label htmlFor="webhook_alert_hours">{t("Peringatkan bila tidak ada webhook selama (jam)")}</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input id="webhook_alert_hours" name="webhook_alert_hours" type="number" min={1} max={168} defaultValue={value} className="w-28" aria-describedby="alert-hours-hint" />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? t("Menyimpan…") : t("Simpan")}
        </Button>
      </div>
      <p id="alert-hours-hint" className="text-xs text-unisa-muted">
        {t("1–168 jam. Saat sepi (mis. malam atau libur) pesan memang jarang masuk, jadi jangan terlalu kecil.")}
      </p>
      {state ? <Notice tone={state.ok ? "success" : "error"}>{t(state.message)}</Notice> : null}
    </form>
  );
}
