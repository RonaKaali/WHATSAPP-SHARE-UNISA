import Image from "next/image";
import logo from "../../public/brand/unisa-logo.png";

/**
 * Logo resmi UNISA (tidak diubah warnanya) + nama produk.
 * `plate`: logo diletakkan di atas kotak putih, untuk latar hijau tua.
 */
export function Brand({ size = "default", plate = false }: { size?: "default" | "large" | "compact"; plate?: boolean }) {
  const width = size === "large" ? 220 : size === "compact" ? 86 : 150;
  const content = (
    <div className={size === "compact" ? "flex items-center gap-2.5" : "grid gap-1.5"}>
      <Image src={logo} alt="UNISA — Universitas 'Aisyiyah Bandung" width={width} priority />
      <span className={`font-semibold tracking-tight text-unisa-green ${size === "large" ? "text-sm" : "text-[12.5px]"}`}>WhatsApp Hub</span>
    </div>
  );
  if (!plate) return content;
  return <div className={`w-fit rounded-xl bg-white ${size === "compact" ? "px-2.5 py-1.5" : "px-4 py-3.5"}`}>{content}</div>;
}
