"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/native-select";
import { Notice } from "@/components/notice";
import { Textarea } from "@/components/textarea";
import { FAQ_CATEGORIES, FAQ_CATEGORY_LABEL, type FaqCategory } from "@/domain/ai";
import type { ActionResult } from "./actions";
import { deleteKbItem, saveFaq, saveNote, setKbItemActive, type KbFormState } from "./kb-actions";
import { useT } from "@/i18n/client";

export type FaqItem = { id: string; category: FaqCategory; question: string; answer: string; isActive: boolean };
export type NoteItem = { id: string; title: string; body: string; isActive: boolean };

function useDialogForm(save: (prev: KbFormState, formData: FormData) => Promise<KbFormState>) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState<KbFormState, FormData>(async (prev, formData) => {
    const next = await save(prev, formData);
    if (next.result?.ok) setOpen(false);
    return next;
  }, { result: null });
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) setFormKey((k) => k + 1);
  };
  return { open, onOpenChange, formKey, state, action, pending };
}

/** Nilai awal kolom: isian yang baru ditolak (agar tidak hilang saat form di-reset), lalu data tersimpan. */
function initial(state: KbFormState, key: string, saved: string | undefined): string | undefined {
  const v = state.submitted?.[key];
  return typeof v === "string" ? v : saved;
}

function ActiveCheckbox({ id, defaultChecked }: { id: string; defaultChecked: boolean }) {
  const t = useT();
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-[14px]">
      <input id={id} type="checkbox" name="is_active" defaultChecked={defaultChecked} className="size-4 accent-unisa-green-dark" />
      {t("Aktif (dipakai AI)")}</label>
  );
}

export function FaqDialog({ faq }: { faq?: FaqItem }) {
  const t = useT();
  const f = useDialogForm(saveFaq);
  return (
    <Dialog open={f.open} onOpenChange={f.onOpenChange}>
      <DialogTrigger render={<Button variant={faq ? "outline" : "default"} size={faq ? "sm" : "default"} />}>{faq ? t("Ubah") : t("Tambah FAQ")}</DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{faq ? t("Ubah FAQ") : t("Tambah FAQ")}</DialogTitle>
          <DialogDescription>{t("Tulis jawaban lengkap dengan angka dan tanggalnya. AI hanya menyebut fakta yang tertulis.")}</DialogDescription>
        </DialogHeader>
        <form key={f.formKey} action={f.action} className="grid gap-4">
          {f.state.result && !f.state.result.ok ? <Notice tone="error">{t(f.state.result.error)}</Notice> : null}
          {faq ? <input type="hidden" name="id" value={faq.id} /> : null}
          <div className="grid gap-1.5">
            <Label htmlFor="faq-category">{t("Kategori")}</Label>
            <NativeSelect id="faq-category" name="category" required defaultValue={initial(f.state, "category", faq?.category) ?? "pmb"}>
              {FAQ_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`${FAQ_CATEGORY_LABEL[c]}|kategori`)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="faq-question">{t("Pertanyaan")}</Label>
            <Input id="faq-question" name="question" required maxLength={500} defaultValue={initial(f.state, "question", faq?.question)} placeholder={t("mis. Berapa biaya pendaftaran?")} autoComplete="off" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="faq-answer">{t("Jawaban")}</Label>
            <Textarea id="faq-answer" name="answer" required rows={6} maxLength={4000} defaultValue={initial(f.state, "answer", faq?.answer)} placeholder={t("mis. Biaya pendaftaran Rp300.000, dibayar lewat virtual account setelah mengisi formulir online.")} />
          </div>
          <ActiveCheckbox id="faq-active" defaultChecked={f.state.submitted ? f.state.submitted.is_active === true : (faq?.isActive ?? true)} />
          <DialogFooter>
            <Button type="submit" disabled={f.pending}>
              {f.pending ? "Menyimpan…" : faq ? t("Simpan perubahan") : t("Tambah")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NoteDialog({ note }: { note?: NoteItem }) {
  const t = useT();
  const f = useDialogForm(saveNote);
  return (
    <Dialog open={f.open} onOpenChange={f.onOpenChange}>
      <DialogTrigger render={<Button variant={note ? "outline" : "default"} size={note ? "sm" : "default"} />}>{note ? t("Ubah") : t("Tambah catatan")}</DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{note ? t("Ubah catatan") : t("Tambah catatan")}</DialogTitle>
          <DialogDescription>{t("Informasi yang tidak berbentuk tanya-jawab, mis. jadwal gelombang, alamat kampus, atau kontak bagian keuangan.")}</DialogDescription>
        </DialogHeader>
        <form key={f.formKey} action={f.action} className="grid gap-4">
          {f.state.result && !f.state.result.ok ? <Notice tone="error">{t(f.state.result.error)}</Notice> : null}
          {note ? <input type="hidden" name="id" value={note.id} /> : null}
          <div className="grid gap-1.5">
            <Label htmlFor="note-title">{t("Judul")}</Label>
            <Input id="note-title" name="title" required maxLength={200} defaultValue={initial(f.state, "title", note?.title)} placeholder={t("mis. Jadwal PMB Gelombang 2")} autoComplete="off" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="note-body">{t("Isi")}</Label>
            <Textarea id="note-body" name="body" required rows={8} maxLength={8000} defaultValue={initial(f.state, "body", note?.body)} />
          </div>
          <ActiveCheckbox id="note-active" defaultChecked={f.state.submitted ? f.state.submitted.is_active === true : (note?.isActive ?? true)} />
          <DialogFooter>
            <Button type="submit" disabled={f.pending}>
              {f.pending ? "Menyimpan…" : note ? t("Simpan perubahan") : t("Tambah")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Aktifkan/nonaktifkan dan hapus (dengan konfirmasi) untuk satu FAQ atau catatan. */
export function KbItemActions({ kind, id, isActive, label, children }: { kind: "faq" | "note"; id: string; isActive: boolean; label: string; children: React.ReactNode }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setResult(await fn());
      setConfirm(false);
    });
  return (
    <div className="grid justify-items-end gap-1.5">
      <div className="flex flex-wrap justify-end gap-2">
        {children}
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setKbItemActive(kind, id, !isActive))}>
          {isActive ? t("Nonaktifkan") : t("Aktifkan")}
        </Button>
        {!confirm ? (
          <Button size="sm" variant="ghost" className="text-unisa-danger" disabled={pending} onClick={() => setConfirm(true)} aria-label={t("Hapus {label}", { label })}>
            {t("Hapus")}</Button>
        ) : null}
      </div>
      {confirm ? (
        <div className="flex flex-wrap items-center justify-end gap-2 text-[13px]">
          <span>{t("Hapus permanen? Bila hanya tidak berlaku lagi, pilih Nonaktifkan.")}</span>
          <Button size="sm" variant="destructive" disabled={pending} onClick={() => run(() => deleteKbItem(kind, id))}>
            {t("Ya, hapus")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
            {t("Batal")}</Button>
        </div>
      ) : null}
      {result && !result.ok ? <p role="alert" className="text-[13px] text-unisa-danger">{t(result.error)}</p> : null}
    </div>
  );
}
