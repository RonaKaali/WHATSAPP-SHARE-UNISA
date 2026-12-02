"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CalendarClock, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isoToWibLocal } from "@/domain/campaign-send";
import { startCampaign } from "./send-actions";
import { useFormat, useT } from "@/i18n/client";


/**
 * Kirim sekarang atau jadwalkan, dengan konfirmasi. Penerima dibekukan saat pengiriman dimulai: Kontak yang
 * ditambahkan setelahnya tidak ikut.
 */
export function SendDialog({
  campaignId,
  campaignName,
  recipients,
  disabledReason,
}: {
  campaignId: string | null;
  campaignName: string;
  recipients: number | null;
  disabledReason: string | null;
}) {
  const t = useT();
  const fmt = useFormat();
  const number = { format: fmt.number };
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"now" | "schedule">("now");
  const [when, setWhen] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const openAs = (m: "now" | "schedule") => {
    setMode(m);
    setError(null);
    if (m === "schedule" && when === "") setWhen(isoToWibLocal(new Date(Date.now() + 60 * 60_000)).slice(0, 14) + "00");
    setOpen(true);
  };

  const submit = () =>
    start(async () => {
      if (!campaignId) return;
      const r = await startCampaign(campaignId, mode === "schedule" ? when : null);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setOpen(false);
      router.refresh();
    });

  const disabled = Boolean(disabledReason) || !campaignId;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => openAs("now")} disabled={disabled}>
          <Send aria-hidden="true" /> {t("Kirim sekarang")}</Button>
        <Button type="button" variant="outline" onClick={() => openAs("schedule")} disabled={disabled}>
          <CalendarClock aria-hidden="true" /> {t("Jadwalkan")}</Button>
      </div>
      {disabledReason ? <p className="text-xs text-unisa-muted">{t(disabledReason)}</p> : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mode === "now" ? t("Kirim Kampanye sekarang?") : t("Jadwalkan Kampanye")}</DialogTitle>
            <DialogDescription>
              {t("{name} ke {n} penerima. Setelah dimulai, Template, isian, dan Filter Audiens tidak bisa diubah. Pengiriman bisa dijeda atau dibatalkan.", { name: campaignName, n: recipients === null ? "…" : number.format(recipients) })}
            </DialogDescription>
          </DialogHeader>
          {mode === "schedule" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="send-at">{t("Tanggal dan jam (WIB)")}</Label>
              <Input id="send-at" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
              <p className="text-xs text-unisa-muted">{t("Penerima ditentukan saat jadwal tiba. Paling lambat 90 hari dari sekarang.")}</p>
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="rounded-lg border border-unisa-danger/30 bg-unisa-danger-soft px-3.5 py-2.5 text-[13px] text-unisa-danger">
              {t(error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t("Batal")}</Button>
            <Button type="button" onClick={submit} disabled={pending || (mode === "schedule" && when === "")}>
              {pending ? t("Memproses…") : mode === "now" ? (recipients === null ? t("Kirim ke penerima") : t("Kirim ke {n} penerima", { n: number.format(recipients) })) : t("Jadwalkan")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
