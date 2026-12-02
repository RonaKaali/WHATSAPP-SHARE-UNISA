"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { signIn, type LoginState } from "./actions";
import { useT } from "@/i18n/client";

export function LoginForm({ notice }: { notice: string | null }) {
  const t = useT();
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, { error: null, email: "" });
  return (
    <form action={action} className="grid gap-4">
      {notice && !state.error ? <FormMessage tone="success">{notice}</FormMessage> : null}
      {state.error ? <FormMessage tone="error">{t(state.error)}</FormMessage> : null}
      <Field label={t("Email")} id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} />
      <Field label={t("Password")} id="password" name="password" type="password" autoComplete="current-password" required />
      <SubmitButton pending={pending}>{pending ? t("Memeriksa…") : t("Masuk")}</SubmitButton>
      <Link href="/reset-password" className="text-center text-[13px] font-semibold text-unisa-accent">
        {t("Lupa password?")}</Link>
    </form>
  );
}
