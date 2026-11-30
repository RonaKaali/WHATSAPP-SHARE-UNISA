"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Notice } from "@/components/notice";
import { deleteLabel, saveLabel, type ActionResult, type LabelFormState } from "./actions";

export type LabelRow = { id: string; name: string; contactCount: number };

export function AddLabelForm() {
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState<LabelFormState, FormData>(async (prev, formData) => {
    const next = await saveLabel(prev, formData);
    if (next.result?.ok) setFormKey((k) => k + 1);
    return next;
  }, { result: null });

  return (
    <section className="grid gap-3 rounded-[20px] border border-unisa-border bg-white p-5" aria-label="Tambah label">
      <form key={formKey} action={action} className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-60 flex-1 gap-1.5">
          <Label htmlFor="label-name">Label baru</Label>
          <Input id="label-name" name="name" required maxLength={40} placeholder="Contoh: Pameran Pendidikan 2026" autoComplete="off" />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Menambah…" : "Tambah label"}
        </Button>
      </form>
      {state.result ? <Notice tone={state.result.ok ? "success" : "error"}>{state.result.ok ? state.result.message : state.result.error}</Notice> : null}
    </section>
  );
}

function RenameLabelDialog({ label }: { label: LabelRow }) {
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
      <DialogTrigger render={<Button size="sm" variant="outline" />}>Ganti nama</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ganti nama label</DialogTitle>
          <DialogDescription>Nama baru langsung tampil di semua Kontak yang memakai label ini.</DialogDescription>
        </DialogHeader>
        <form key={formKey} action={action} className="grid gap-4">
          {state.result && !state.result.ok ? <Notice tone="error">{state.result.error}</Notice> : null}
          <input type="hidden" name="id" value={label.id} />
          <div className="grid gap-1.5">
            <Label htmlFor={`label-${label.id}`}>Nama label</Label>
            <Input id={`label-${label.id}`} name="name" required maxLength={40} defaultValue={label.name} autoComplete="off" />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteLabelDialog({ label, onDone }: { label: LabelRow; onDone: (result: ActionResult) => void }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="destructive" />}>Hapus</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hapus label &ldquo;{label.name}&rdquo;?</DialogTitle>
          <DialogDescription>
            {label.contactCount > 0
              ? `Label dilepas dari ${label.contactCount.toLocaleString("id-ID")} Kontak. Kontaknya tidak ikut terhapus.`
              : "Label ini belum dipakai Kontak mana pun."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Batal</DialogClose>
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
            {pending ? "Menghapus…" : "Hapus label"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LabelsTable({ rows }: { rows: LabelRow[] }) {
  const [feedback, setFeedback] = useState<ActionResult | null>(null);

  if (rows.length === 0) {
    return <p className="rounded-[20px] border border-unisa-border bg-white p-6 text-unisa-muted">Belum ada label. Tambahkan label pertama di atas.</p>;
  }

  return (
    <section className="grid gap-3 rounded-[20px] border border-unisa-border bg-white p-5" aria-label="Daftar label">
      {feedback ? <Notice tone={feedback.ok ? "success" : "error"}>{feedback.ok ? feedback.message : feedback.error}</Notice> : null}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Label</TableHead>
              <TableHead className="text-right">Kontak</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-semibold">{row.name}</TableCell>
                <TableCell className="text-right tabular-nums">{row.contactCount.toLocaleString("id-ID")}</TableCell>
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
