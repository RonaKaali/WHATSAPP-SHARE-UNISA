"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Notice } from "@/components/notice";
import { deleteLabel, saveLabel, type ActionResult, type LabelFormState } from "./actions";
import { useFormat, useT } from "@/i18n/client";

export type LabelRow = { id: string; name: string; contactCount: number };

export function AddLabelForm() {
  const t = useT();
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState<LabelFormState, FormData>(async (prev, formData) => {
    const next = await saveLabel(prev, formData);
    if (next.result?.ok) setFormKey((k) => k + 1);
    return next;
  }, { result: null });

  return (
    <section className="grid gap-3 unisa-card p-5" aria-label={t("Tambah label")}>
      <form key={formKey} action={action} className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-60 flex-1 gap-1.5">
          <Label htmlFor="label-name">{t("Label baru")}</Label>
          <Input id="label-name" name="name" required maxLength={40} placeholder={t("Contoh: Pameran Pendidikan 2026")} autoComplete="off" />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? t("Menambah…") : t("Tambah label")}
        </Button>
      </form>
      {state.result ? <Notice tone={state.result.ok ? "success" : "error"}>{t(state.result.ok ? state.result.message : state.result.error)}</Notice> : null}
    </section>
  );
}

function RenameLabelDialog({ label }: { label: LabelRow }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState<LabelFormState, FormData>(async (prev, formData) => {
    const next = await saveLabel(prev, formData);
    if (next.result?.ok) setOpen(false);
    return next;
  }, { result: null });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setFormKey((k) => k + 1);
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="outline" />}>{t("Ganti nama")}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Ganti nama label")}</DialogTitle>
          <DialogDescription>{t("Nama baru langsung tampil di semua Kontak yang memakai label ini.")}</DialogDescription>
        </DialogHeader>
        <form key={formKey} action={action} className="grid gap-4">
          {state.result && !state.result.ok ? <Notice tone="error">{t(state.result.error)}</Notice> : null}
          <input type="hidden" name="id" value={label.id} />
          <div className="grid gap-1.5">
            <Label htmlFor={`label-${label.id}`}>{t("Nama label")}</Label>
            <Input id={`label-${label.id}`} name="name" required maxLength={40} defaultValue={label.name} autoComplete="off" />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? t("Menyimpan…") : t("Simpan")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteLabelDialog({ label, onDone }: { label: LabelRow; onDone: (result: ActionResult) => void }) {
  const t = useT();
  const fmt = useFormat();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="destructive" />}>{t("Hapus")}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Hapus label “{name}”?", { name: label.name })}</DialogTitle>
          <DialogDescription>
            {label.contactCount > 0
              ? t("Label dilepas dari {n} Kontak. Kontaknya tidak ikut terhapus.", { n: fmt.number(label.contactCount) })
              : t("Label ini belum dipakai Kontak mana pun.")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{t("Batal")}</DialogClose>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await deleteLabel(label.id);
                setOpen(false);
                onDone(result);
              })
            }
          >
            {pending ? t("Menghapus…") : t("Hapus label")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LabelsTable({ rows }: { rows: LabelRow[] }) {
  const t = useT();
  const fmt = useFormat();
  const [feedback, setFeedback] = useState<ActionResult | null>(null);

  if (rows.length === 0) {
    return <p className="unisa-card p-5 text-unisa-muted">{t("Belum ada label. Tambahkan label pertama di atas.")}</p>;
  }

  return (
    <section className="grid gap-3 unisa-card p-5" aria-label={t("Daftar label")}>
      {feedback ? <Notice tone={feedback.ok ? "success" : "error"}>{t(feedback.ok ? feedback.message : feedback.error)}</Notice> : null}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Label")}</TableHead>
              <TableHead className="text-right">{t("Kontak")}</TableHead>
              <TableHead className="text-right">{t("Aksi")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-semibold">{row.name}</TableCell>
                <TableCell className="text-right tabular-nums">{fmt.number(row.contactCount)}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <RenameLabelDialog label={row} />
                    <DeleteLabelDialog label={row} onDone={setFeedback} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
