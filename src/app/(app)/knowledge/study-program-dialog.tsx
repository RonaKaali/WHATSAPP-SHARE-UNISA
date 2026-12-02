"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/native-select";
import { Textarea } from "@/components/textarea";
import { Notice } from "@/components/notice";
import { STUDY_PROGRAM_LEVELS } from "@/domain/contacts";
import { saveStudyProgram, type StudyProgramFormState } from "./actions";
import { useT } from "@/i18n/client";

type Program = { id: string; name: string; level: string; faculty: string; aiDescription: string };

/** Tanpa `program`: tambah baru. Dengan `program`: ubah. */
export function StudyProgramDialog({ program }: { program?: Program }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState<StudyProgramFormState, FormData>(async (prev, formData) => {
    const next = await saveStudyProgram(prev, formData);
    // Tersimpan: tutup dialog; daftar di halaman sudah diperbarui oleh revalidasi.
    if (next.result?.ok) setOpen(false);
    return next;
  }, { result: null });
  const editing = Boolean(program);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setFormKey((k) => k + 1);
      }}
    >
      <DialogTrigger render={<Button variant={editing ? "outline" : "default"} size={editing ? "sm" : "default"} />}>
        {editing ? t("Ubah") : t("Tambah Program Studi")}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? t("Ubah Program Studi") : t("Tambah Program Studi")}</DialogTitle>
          <DialogDescription>{t("Program Studi dipakai untuk mengelompokkan Kontak dan menargetkan Kampanye.")}</DialogDescription>
        </DialogHeader>
        <form key={formKey} action={action} className="grid gap-4">
          {state.result && !state.result.ok ? <Notice tone="error">{t(state.result.error)}</Notice> : null}
          {program ? <input type="hidden" name="id" value={program.id} /> : null}
          <div className="grid gap-1.5">
            <Label htmlFor="program-name">{t("Nama Program Studi")}</Label>
            <Input id="program-name" name="name" required maxLength={120} defaultValue={program?.name} placeholder={t("Contoh: Keperawatan")} autoComplete="off" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="program-level">{t("Jenjang")}</Label>
            <NativeSelect id="program-level" name="level" required defaultValue={program?.level ?? "S1"}>
              {STUDY_PROGRAM_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="program-faculty">{t("Fakultas (opsional)")}</Label>
            <Input id="program-faculty" name="faculty" maxLength={120} defaultValue={program?.faculty} autoComplete="off" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="program-ai">{t("Deskripsi untuk AI (opsional)")}</Label>
            <Textarea
              id="program-ai"
              name="ai_description"
              rows={5}
              maxLength={2000}
              defaultValue={program?.aiDescription}
              aria-describedby="program-ai-hint"
              placeholder={t("mis. Lama studi 4 tahun, akreditasi Baik Sekali, prospek kerja di rumah sakit dan puskesmas.")}
            />
            <p id="program-ai-hint" className="text-xs text-unisa-muted">
              {t("AI hanya menyebut fakta yang tertulis di sini, di FAQ, atau di Catatan.")}</p>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Menyimpan…" : editing ? t("Simpan perubahan") : t("Tambah")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
