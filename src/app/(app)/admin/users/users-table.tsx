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
import { useFormat, useT } from "@/i18n/client";

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  isMe: boolean;
};


export function UsersTable({ rows }: { rows: UserRow[] }) {
  const t = useT();
  const fmt = useFormat();
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>) {
    setFeedback(null);
    startTransition(async () => setFeedback(await action()));
  }

  if (rows.length === 0) {
    return <p className="unisa-card p-5 text-unisa-muted">{t("Belum ada pengguna. Tambahkan pengguna pertama.")}</p>;
  }

  return (
    <section className="grid gap-3 unisa-card p-5" aria-label={t("Daftar pengguna")} aria-busy={pending}>
      {feedback ? (
        <p role={feedback.ok ? "status" : "alert"} className={`rounded-lg border px-3.5 py-2.5 text-[13px] ${feedback.ok ? "border-unisa-border-mint bg-unisa-mint text-unisa-accent" : "border-unisa-danger/30 bg-unisa-danger-soft text-unisa-danger"}`}>
          {t(feedback.ok ? feedback.message : feedback.error)}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Nama")}</TableHead>
              <TableHead>{t("Email")}</TableHead>
              <TableHead>{t("Peran")}</TableHead>
              <TableHead>{t("Status")}</TableHead>
              <TableHead>{t("Dibuat")}</TableHead>
              <TableHead className="text-right">{t("Aksi")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-semibold">
                  {row.name || "—"}
                  {row.isMe ? <span className="ml-2 text-xs font-medium text-unisa-muted">{t("(Anda)")}</span> : null}
                </TableCell>
                <TableCell>{row.email}</TableCell>
                <TableCell>
                  {row.isMe ? (
                    t(ROLE_LABEL[row.role])
                  ) : (
                    <Select
                      items={{ admin: t(ROLE_LABEL.admin), cs: t(ROLE_LABEL.cs) }}
                      value={row.role}
                      disabled={pending}
                      onValueChange={(value) => {
                        if (value === "admin" || value === "cs") run(() => changeRole(row.id, value));
                      }}
                    >
                      <SelectTrigger size="sm" aria-label={t("Peran {name}", { name: row.name })}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">{t("Admin")}</SelectItem>
                        <SelectItem value="cs">{t("Staf CS")}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={row.isActive ? "secondary" : "outline"}>{row.isActive ? t("Aktif") : t("Nonaktif")}</Badge>
                </TableCell>
                <TableCell>{fmt.date(row.createdAt, "medium")}</TableCell>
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
                          {row.isActive ? t("Nonaktifkan") : t("Aktifkan")}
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
  const t = useT();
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
      <DialogTrigger render={<Button size="sm" variant="outline" />}>{t("Atur password")}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Atur password")}</DialogTitle>
          <DialogDescription>
            {t("Password baru untuk {name} ({email}). Berikan password ini kepada pemilik akun.", { name: row.name || row.email, email: row.email })}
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
          {error ? <Notice tone="error">{t(error)}</Notice> : null}
          <div className="grid gap-1.5">
            <Label htmlFor={fieldId}>{t("Password baru")}</Label>
            <PasswordField id={fieldId} label={t("password baru")} value={password} onChange={setPasswordValue} />
            <p id={`${fieldId}-hint`} className="text-xs text-unisa-muted">
              {t("Minimal {n} karakter.", { n: PASSWORD_MIN })}
            </p>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? t("Menyimpan…") : t("Simpan password")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ row, onDone }: { row: UserRow; onDone: (r: ActionResult) => void }) {
  const t = useT();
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
      <DialogTrigger render={<Button size="sm" variant="destructive" />}>{t("Hapus")}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Hapus akun?")}</DialogTitle>
          <DialogDescription>
            {t("Akun {name} ({email}) dihapus permanen dan tidak bisa dipulihkan. Pesan, Kontak, dan Kampanye yang pernah ia tangani tetap tersimpan tanpa nama pelakunya.", { name: row.name || row.email, email: row.email })}
          </DialogDescription>
        </DialogHeader>
        {error ? <Notice tone="error">{t(error)}</Notice> : null}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{t("Batal")}</DialogClose>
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
            {pending ? t("Menghapus…") : t("Hapus akun")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
