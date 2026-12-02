"use client";

import Image from "next/image";
import { useT } from "@/i18n/client";
import logo from "../../public/brand/unisa-logo.png";
import emblem from "../../public/brand/unisa-lambang.png";

/**
 * Logo resmi UNISA (warnanya tidak diubah) + nama produk.
 * Di mode gelap logo diletakkan di atas kotak putih agar tetap terbaca.
 */
export function Brand({ size = "default" }: { size?: "default" | "large" }) {
  const t = useT();
  const width = size === "large" ? 220 : 150;
  return (
    <div className="grid w-fit gap-1.5 dark:rounded-xl dark:bg-white dark:px-4 dark:py-3">
      <Image src={logo} alt={t("UNISA — Universitas 'Aisyiyah Bandung")} width={width} priority />
      <span className={`font-heading font-extrabold text-unisa-green-dark ${size === "large" ? "text-sm" : "text-[12.5px]"}`}>WhatsApp Hub</span>
    </div>
  );
}

/** Lambang resmi UNISA (dari "LOGO ASLI UNISA"; hanya latar putihnya dibuang, warnanya tidak diubah). */
export function UnisaEmblem({ size = 38, className }: { size?: number; className?: string }) {
  const t = useT();
  return <Image src={emblem} alt={t("Lambang Universitas 'Aisyiyah Bandung")} width={size} height={size} className={className} priority />;
}
