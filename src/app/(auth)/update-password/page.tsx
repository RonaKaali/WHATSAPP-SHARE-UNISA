import type { Metadata } from "next";
import { UpdatePasswordForm } from "./update-form";

export const metadata: Metadata = { title: "Buat password baru — UNISA WhatsApp Hub" };

export default function UpdatePasswordPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Buat password baru</h1>
      <p className="mb-6 text-[13px] text-unisa-muted">Minimal 8 karakter.</p>
      <UpdatePasswordForm />
    </>
  );
}
