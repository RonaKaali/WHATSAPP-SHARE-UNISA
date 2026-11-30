import type { Metadata } from "next";
import { UpdatePasswordForm } from "./update-form";

export const metadata: Metadata = { title: "Buat password baru — UNISA WhatsApp Hub" };

export default function UpdatePasswordPage() {
  return (
    <>
      <h1 className="mb-2 text-[28px] leading-tight font-bold tracking-[-0.02em]">Buat password baru</h1>
      <p className="mb-8 text-[14.5px] text-unisa-muted">Minimal 8 karakter.</p>
      <UpdatePasswordForm />
    </>
  );
}
