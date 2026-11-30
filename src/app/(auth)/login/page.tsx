import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk — UNISA WhatsApp Hub" };

const NOTICES: Record<string, string> = {
  nonaktif: "Akun Anda dinonaktifkan. Hubungi Admin untuk mengaktifkannya kembali.",
  keluar: "Anda sudah keluar.",
  "password-diubah": "Password berhasil diubah. Silakan masuk dengan password baru.",
  "tautan-kedaluwarsa": "Tautan sudah kedaluwarsa atau tidak valid. Minta tautan baru.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { pesan } = await searchParams;
  const notice = typeof pesan === "string" ? (NOTICES[pesan] ?? null) : null;
  return (
    <>
      <h1 className="mb-2 text-[28px] leading-tight font-bold tracking-[-0.02em]">Masuk</h1>
      <p className="mb-8 text-[14.5px] text-unisa-muted">Gunakan email dan password akun UNISA WhatsApp Hub Anda.</p>
      <LoginForm notice={notice} />
    </>
  );
}
