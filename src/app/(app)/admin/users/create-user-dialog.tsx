"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/notice";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PASSWORD_MIN, ROLE_LABEL } from "@/domain/users";
import { createUser, type CreateUserState } from "./actions";
import { PasswordField } from "./password-field";

export function CreateUserDialog() {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState<CreateUserState, FormData>(createUser, { result: null });
  const keep = state.result && !state.result.ok ? state.submitted : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setFormKey((k) => k + 1);
      }}
    >
      <DialogTrigger render={<Button />}>Tambah pengguna</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tambah pengguna</DialogTitle>
          <DialogDescription>Akun langsung aktif. Berikan email dan password awal kepada pengguna agar ia bisa masuk.</DialogDescription>
        </DialogHeader>
        <form key={formKey} action={action} className="grid gap-4">
          {state.result ? <Notice tone={state.result.ok ? "success" : "error"}>{state.result.ok ? state.result.message : state.result.error}</Notice> : null}
          <div className="grid gap-1.5">
            <Label htmlFor="user-name">Nama</Label>
            <Input id="user-name" name="name" required maxLength={120} autoComplete="off" defaultValue={keep?.name} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="user-email">Email</Label>
            <Input id="user-email" name="email" type="email" required autoComplete="off" defaultValue={keep?.email} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="user-password">Password awal</Label>
            <PasswordField id="user-password" label="password" />
            <p id="user-password-hint" className="text-xs text-unisa-muted">
              Minimal {PASSWORD_MIN} karakter. Pengguna bisa menggantinya lewat Lupa password.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="user-role">Peran</Label>
            <Select name="role" items={ROLE_LABEL} defaultValue={keep?.role === "admin" ? "admin" : "cs"}>
              <SelectTrigger id="user-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cs">Staf CS</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Membuat akun…" : "Buat akun"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
