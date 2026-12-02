import type { Metadata } from "next";
import { ResetForm } from "./reset-form";
import { T } from "@/i18n/client";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Reset password")} — UNISA WhatsApp Hub` };
}

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="mb-2 text-[28px] leading-tight font-extrabold"><T>{"Lupa password"}</T></h1>
      <p className="mb-8 text-[14.5px] text-unisa-muted"><T>{"Masukkan email akun Anda. Kami kirim tautan untuk membuat password baru."}</T></p>
      <ResetForm />
    </>
  );
}
