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
import { useT } from "@/i18n/client";

export function CreateUserDialog() {
  const t = useT();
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
      <DialogTrigger render={<Button />}>{t("Tambah pengguna")}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Tambah pengguna")}</DialogTitle>
          <DialogDescription>{t("Akun langsung aktif. Berikan email dan password awal kepada pengguna agar ia bisa masuk.")}</DialogDescription>
        </DialogHeader>
        <form key={formKey} action={action} className="grid gap-4">
          {state.result ? <Notice tone={state.result.ok ? "success" : "error"}>{t(state.result.ok ? state.result.message : state.result.error)}</Notice> : null}
          <div className="grid gap-1.5">
            <Label htmlFor="user-name">{t("Nama")}</Label>
            <Input id="user-name" name="name" required maxLength={120} autoComplete="off" defaultValue={keep?.name} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="user-email">{t("Email")}</Label>
            <Input id="user-email" name="email" type="email" required autoComplete="off" defaultValue={keep?.email} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="user-password">{t("Password awal")}</Label>
            <PasswordField id="user-password" label={t("password")} />
            <p id="user-password-hint" className="text-xs text-unisa-muted">
              {t("Minimal {n} karakter. Pengguna bisa menggantinya lewat Lupa password.", { n: PASSWORD_MIN })}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="user-role">{t("Peran")}</Label>
            <Select name="role" items={{ admin: t(ROLE_LABEL.admin), cs: t(ROLE_LABEL.cs) }} defaultValue={keep?.role === "admin" ? "admin" : "cs"}>
              <SelectTrigger id="user-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cs">{t("Staf CS")}</SelectItem>
                <SelectItem value="admin">{t("Admin")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? t("Membuat akun…") : t("Buat akun")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
