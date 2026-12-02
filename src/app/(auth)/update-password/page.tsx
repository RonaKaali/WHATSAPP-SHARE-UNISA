import type { Metadata } from "next";
import { UpdatePasswordForm } from "./update-form";
import { T } from "@/i18n/client";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Buat password baru")} — UNISA WhatsApp Hub` };
}

export default function UpdatePasswordPage() {
  return (
    <>
      <h1 className="mb-2 text-[28px] leading-tight font-extrabold"><T>{"Buat password baru"}</T></h1>
      <p className="mb-8 text-[14.5px] text-unisa-muted"><T>{"Minimal 8 karakter."}</T></p>
      <UpdatePasswordForm />
    </>
  );
}
