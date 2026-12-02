"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_LABEL, type Role } from "@/domain/users";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/notice";
import { PASSWORD_MIN } from "@/domain/users";
import { changeRole, deleteUser, setActive, setPassword, type ActionResult } from "./actions";
import { PasswordField } from "./password-field";

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  isMe: boolean;
};

const dateFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium" });

export function UsersTable({ rows }: { rows: UserRow[] }) {
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>) {
    setFeedback(null);
    startTransition(async () => setFeedback(await action()));
  }

  if (rows.length === 0) {
    return <p className="unisa-card p-5 text-unisa-muted">Belum ada pengguna. Tambahkan pengguna pertama.</p>;
  }

  return (
    <section className="grid gap-3 unisa-card p-5" aria-label="Daftar pengguna" aria-busy={pending}>
      {feedback ? (
        <p role={feedback.ok ? "status" : "alert"} className={`rounded-lg border px-3.5 py-2.5 text-[13px] ${feedback.ok ? "border-unisa-border-mint bg-unisa-mint text-unisa-accent" : "border-unisa-danger/30 bg-unisa-danger-soft text-unisa-danger"}`}>
          {feedback.ok ? feedback.message : feedback.error}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Peran</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Dibuat</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-semibold">
                  {row.name || "—"}
                  {row.isMe ? <span className="ml-2 text-xs font-medium text-unisa-muted">(Anda)</span> : null}
                </TableCell>
                <TableCell>{row.email}</TableCell>
                <TableCell>
                  {row.isMe ? (
                    ROLE_LABEL[row.role]
                  ) : (
                    <Select
                      items={ROLE_LABEL}
                      value={row.role}
                      disabled={pending}
                      onValueChange={(value) => {
                        if (value === "admin" || value === "cs") run(() => changeRole(row.id, value));
                      }}
                    >
                      <SelectTrigger size="sm" aria-label={`Peran ${row.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="cs">Staf CS</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={row.isActive ? "secondary" : "outline"}>{row.isActive ? "Aktif" : "Nonaktif"}</Badge>
                </TableCell>
                <TableCell>{dateFormat.format(new Date(row.createdAt))}</TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-2">
                    <PasswordDialog row={row} onDone={setFeedback} />
                    {row.isMe ? null : (
                      <>
                        <Button
                          size="sm"
                          variant={row.isActive ? "outline" : "default"}
                          disabled={pending}
                          onClick={() => run(() => setActive(row.id, !row.isActive))}
                        >
                          {row.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                        <DeleteDialog row={row} onDone={setFeedback} />
                      </>
                    )}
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

function PasswordDialog({ row, onDone }: { row: UserRow; onDone: (r: ActionResult) => void }) {
  const [open, setOpen] = useState(false);
  const [password, setPasswordValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fieldId = `password-${row.id}`;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setPasswordValue("");
        setError(null);
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="outline" />}>Atur password</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Atur password</DialogTitle>
          <DialogDescription>
            Password baru untuk {row.name || row.email} ({row.email}). Berikan password ini kepada pemilik akun.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            startTransition(async () => {
              const result = await setPassword(row.id, password);
              if (result.ok) {
                setOpen(false);
                onDone(result);
              } else setError(result.error);
            });
          }}
        >
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="grid gap-1.5">
            <Label htmlFor={fieldId}>Password baru</Label>
            <PasswordField id={fieldId} label="password baru" value={password} onChange={setPasswordValue} />
            <p id={`${fieldId}-hint`} className="text-xs text-unisa-muted">
              Minimal {PASSWORD_MIN} karakter.
            </p>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ row, onDone }: { row: UserRow; onDone: (r: ActionResult) => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="destructive" />}>Hapus</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hapus akun?</DialogTitle>
          <DialogDescription>
            Akun {row.name || row.email} ({row.email}) dihapus permanen dan tidak bisa dipulihkan. Pesan, Kontak, dan Kampanye yang pernah ia tangani tetap tersimpan tanpa nama pelakunya.
          </DialogDescription>
        </DialogHeader>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Batal</DialogClose>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await deleteUser(row.id);
                if (result.ok) {
                  setOpen(false);
                  onDone(result);
                } else setError(result.error);
              })
            }
          >
            {pending ? "Menghapus…" : "Hapus akun"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
