import type { Metadata } from "next";
import { getCurrentUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Ringkasan — UNISA WhatsApp Hub" };

export default async function DashboardPage() {
  const user = await getCurrentUser();
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Halo, {user.name}!</h1>
      <section className="rounded-[20px] border border-unisa-border bg-white p-6">
        <h2 className="mb-1 text-[17px] font-bold">Belum ada data untuk ditampilkan</h2>
        <p className="max-w-prose text-unisa-muted">
          Ringkasan kampanye, balasan, dan Minat Mendaftar muncul di sini setelah nomor WhatsApp terhubung dan kampanye pertama dikirim.
        </p>
      </section>
    </>
  );
}
