import type { Metadata } from "next";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Reset password — UNISA WhatsApp Hub" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Lupa password</h1>
      <p className="mb-6 text-[13px] text-unisa-muted">Masukkan email akun Anda. Kami kirim tautan untuk membuat password baru.</p>
      <ResetForm />
    </>
  );
}
