import type { Metadata } from "next";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Reset password — UNISA WhatsApp Hub" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="mb-2 text-[28px] leading-tight font-bold tracking-[-0.02em]">Lupa password</h1>
      <p className="mb-8 text-[14.5px] text-unisa-muted">Masukkan email akun Anda. Kami kirim tautan untuk membuat password baru.</p>
      <ResetForm />
    </>
  );
}
