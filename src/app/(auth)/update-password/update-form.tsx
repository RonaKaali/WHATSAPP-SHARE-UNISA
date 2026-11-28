"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { updatePassword, type UpdatePasswordState } from "./actions";

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState<UpdatePasswordState, FormData>(updatePassword, { error: null });
  return (
    <form action={action} className="grid gap-4">
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      <Field label="Password baru" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <Field label="Ulangi password baru" id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
      <SubmitButton pending={pending}>{pending ? "Menyimpan…" : "Simpan password"}</SubmitButton>
    </form>
  );
}
