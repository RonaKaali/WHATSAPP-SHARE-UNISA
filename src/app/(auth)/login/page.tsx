import type { Metadata } from "next";
import { LoginForm } from "./login-form";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Masuk")} — UNISA WhatsApp Hub` };
}

const NOTICES: Record<string, string> = {
  nonaktif: "Akun Anda dinonaktifkan. Hubungi Admin untuk mengaktifkannya kembali.",
  keluar: "Anda sudah keluar.",
  "password-diubah": "Password berhasil diubah. Silakan masuk dengan password baru.",
  "tautan-kedaluwarsa": "Tautan sudah kedaluwarsa atau tidak valid. Minta tautan baru.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getT();
  const { pesan } = await searchParams;
  const notice = typeof pesan === "string" && NOTICES[pesan] ? t(NOTICES[pesan]) : null;
  return (
    <>
      <h1 className="mb-2 text-[28px] leading-tight font-extrabold">{t("Masuk")}</h1>
      <p className="mb-8 text-[14.5px] text-unisa-muted">{t("Gunakan email dan password akun UNISA WhatsApp Hub Anda.")}</p>
      <LoginForm notice={notice} />
    </>
  );
}
