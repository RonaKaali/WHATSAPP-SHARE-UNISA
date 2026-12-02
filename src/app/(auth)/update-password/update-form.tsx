"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { updatePassword, type UpdatePasswordState } from "./actions";
import { useT } from "@/i18n/client";

export function UpdatePasswordForm() {
  const t = useT();
  const [state, action, pending] = useActionState<UpdatePasswordState, FormData>(updatePassword, { error: null });
  return (
    <form action={action} className="grid gap-4">
      {state.error ? <FormMessage tone="error">{t(state.error)}</FormMessage> : null}
      <Field label={t("Password baru")} id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <Field label={t("Ulangi password baru")} id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
      <SubmitButton pending={pending}>{pending ? t("Menyimpan…") : t("Simpan password")}</SubmitButton>
    </form>
  );
}
