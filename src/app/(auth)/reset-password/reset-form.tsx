"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { requestPasswordReset, type ResetState } from "./actions";

export function ResetForm() {
  const [state, action, pending] = useActionState<ResetState, FormData>(requestPasswordReset, { sent: false, error: null });
  if (state.sent) {
    return (
      <div className="grid gap-4">
        <FormMessage tone="success">
          Jika email itu terdaftar, tautan untuk membuat password baru sudah kami kirim. Periksa kotak masuk dan folder spam.
        </FormMessage>
        <Link href="/login" className="text-center text-[13px] font-semibold text-unisa-accent">
          Kembali ke halaman masuk
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4">
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      <Field label="Email" id="email" name="email" type="email" autoComplete="email" required />
      <SubmitButton pending={pending}>{pending ? "Mengirim…" : "Kirim tautan reset"}</SubmitButton>
      <Link href="/login" className="text-center text-[13px] font-semibold text-unisa-accent">
        Kembali ke halaman masuk
      </Link>
    </form>
  );
}
