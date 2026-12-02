"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatPhone } from "@/domain/contacts";
import { normalizeIndonesianMobile } from "@/domain/phone";
import { deleteContactPermanently } from "../actions";
import { useT } from "@/i18n/client";

/** Zona bahaya di halaman Kontak (Admin): hapus permanen dengan mengetik ulang nomor. */
export function DeleteContact({ contactId, phoneE164, name }: { contactId: string; phoneE164: string; name: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const normalized = normalizeIndonesianMobile(typed);
  const matches = normalized.ok && normalized.e164 === phoneE164;

  return (
    <section className="grid gap-3 unisa-card border-unisa-danger/30 p-5" aria-labelledby="hapus-kontak">
      <h2 id="hapus-kontak" className="text-[17px] font-extrabold">
        {t("Hapus data Kontak")}</h2>
      <p className="text-[13px] text-unisa-muted">
        {t("Untuk permintaan pemilik data. Kontak, Percakapan, pesan, label, dan riwayat Persetujuannya dihapus permanen.")}</p>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setTyped("");
            setError(null);
          }
        }}
      >
        <DialogTrigger render={<Button variant="destructive" className="justify-self-start" />}>
          <Trash2 aria-hidden="true" /> {t("Hapus permanen")}</DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Hapus {name} secara permanen?", { name: name || formatPhone(phoneE164) })}</DialogTitle>
            <DialogDescription>
              {t("Semua Percakapan, pesan, label, dan riwayat Persetujuan Kontak ini ikut terhapus dan tidak bisa dikembalikan. Bila nomor ini mengirim pesan lagi, ia tercatat sebagai Kontak Belum Dikenal yang baru.")}</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!matches) return;
              setError(null);
              startTransition(async () => {
                const result = await deleteContactPermanently(contactId, typed);
                if (result && !result.ok) setError(result.error);
              });
            }}
          >
            <label htmlFor="confirm-phone" className="text-[13px] font-semibold">
              {t("Ketik ulang nomornya:")} <span className="tabular-nums">{formatPhone(phoneE164)}</span>
            </label>
            <Input
              id="confirm-phone"
              inputMode="tel"
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              aria-describedby={error ? "confirm-error" : undefined}
              aria-invalid={error ? true : undefined}
            />
            {error ? (
              <p id="confirm-error" role="alert" className="text-[13px] text-unisa-danger">
                {t(error)}
              </p>
            ) : null}
            <DialogFooter className="mt-2">
              <DialogClose render={<Button type="button" variant="outline" />}>{t("Batal")}</DialogClose>
              <Button type="submit" variant="destructive" disabled={!matches || pending} className={matches ? "bg-unisa-danger-solid! text-white! hover:bg-unisa-danger-solid/90!" : undefined}>
                {pending ? t("Menghapus…") : t("Hapus permanen")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
