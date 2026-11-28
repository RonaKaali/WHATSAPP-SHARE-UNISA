"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AUTH_ERROR_MESSAGES, authenticate } from "@/server/auth/authenticate";

export type LoginState = { error: string | null; email: string };

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Isi email dan password.", email };

  const result = await authenticate(await createClient(), email, password);
  if (!result.ok) return { error: AUTH_ERROR_MESSAGES[result.reason], email };
  redirect("/dashboard");
}
