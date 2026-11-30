"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setContactType } from "../actions";

/** Staf CS menentukan jenis Kontak Belum Dikenal. */
export function ContactTypeForm({ contactId, conversationId }: { contactId: string; conversationId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const choose = (type: "calon_mahasiswa" | "mahasiswa_baru") =>
    startTransition(async () => {
      const r = await setContactType(contactId, conversationId, type);
      setError(r.ok ? null : r.message);
    });
  return (
    <div className="grid gap-1.5">
      <p className="text-[12.5px] text-unisa-muted">Jenis belum diketahui. Tentukan dari isi Percakapan:</p>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" disabled={pending} onClick={() => choose("calon_mahasiswa")}>
          Calon Mahasiswa
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => choose("mahasiswa_baru")}>
          Mahasiswa Baru
        </Button>
      </div>
      {error ? <p role="alert" className="text-[12.5px] text-unisa-danger">{error}</p> : null}
    </div>
  );
}
