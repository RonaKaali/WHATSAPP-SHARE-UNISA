"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE_LABEL } from "@/domain/users";
import { inviteUser, type InviteState } from "./actions";

export function InviteDialog() {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteUser, { result: null });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setFormKey((k) => k + 1);
      }}
    >
      <DialogTrigger render={<Button />}>Undang pengguna</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Undang pengguna</DialogTitle>
          <DialogDescription>Pengguna menerima email untuk membuat password, lalu bisa masuk.</DialogDescription>
        </DialogHeader>
        <form key={formKey} action={action} className="grid gap-4">
          {state.result ? (
            <p role={state.result.ok ? "status" : "alert"} className={`rounded-lg border px-3.5 py-2.5 text-[13px] ${state.result.ok ? "border-unisa-border-mint bg-unisa-mint text-unisa-accent" : "border-unisa-danger/30 bg-unisa-danger-soft text-unisa-danger"}`}>
              {state.result.ok ? state.result.message : state.result.error}
            </p>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="invite-name">Nama</Label>
            <Input id="invite-name" name="name" required maxLength={120} autoComplete="off" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="invite-email">Email</Label>
            <Input id="invite-email" name="email" type="email" required autoComplete="off" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="invite-role">Peran</Label>
            <Select name="role" items={ROLE_LABEL} defaultValue="cs">
              <SelectTrigger id="invite-role" className="w-full">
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
              {pending ? "Mengirim…" : "Kirim undangan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
