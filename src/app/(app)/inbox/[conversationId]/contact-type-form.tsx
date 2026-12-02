"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setContactType } from "../actions";
import { useT } from "@/i18n/client";

/** Staf CS menentukan jenis Kontak Belum Dikenal. */
export function ContactTypeForm({ contactId, conversationId }: { contactId: string; conversationId: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const choose = (type: "calon_mahasiswa" | "mahasiswa_baru") =>
    startTransition(async () => {
      const r = await setContactType(contactId, conversationId, type);
      setError(r.ok ? null : r.message);
    });
  return (
    <div className="grid gap-1.5">
      <p className="text-[12.5px] text-unisa-muted">{t("Jenis belum diketahui. Tentukan dari isi Percakapan:")}</p>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" disabled={pending} onClick={() => choose("calon_mahasiswa")}>
          {t("Calon Mahasiswa")}</Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => choose("mahasiswa_baru")}>
          {t("Mahasiswa Baru")}</Button>
      </div>
      {error ? <p role="alert" className="text-[12.5px] text-unisa-danger">{t(error)}</p> : null}
    </div>
  );
}
