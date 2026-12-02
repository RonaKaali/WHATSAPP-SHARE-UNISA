import Image from "next/image";
import logo from "../../public/brand/unisa-logo.png";

/**
 * Logo resmi UNISA (warnanya tidak diubah) + nama produk.
 * Di mode gelap logo diletakkan di atas kotak putih agar tetap terbaca.
 */
export function Brand({ size = "default" }: { size?: "default" | "large" }) {
  const width = size === "large" ? 220 : 150;
  return (
    <div className="grid w-fit gap-1.5 dark:rounded-xl dark:bg-white dark:px-4 dark:py-3">
      <Image src={logo} alt="UNISA — Universitas 'Aisyiyah Bandung" width={width} priority />
      <span className={`font-heading font-extrabold text-unisa-green-dark ${size === "large" ? "text-sm" : "text-[12.5px]"}`}>WhatsApp Hub</span>
    </div>
  );
}
