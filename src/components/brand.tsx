import Image from "next/image";
import logo from "../../public/brand/unisa-logo.png";

/** Logo resmi UNISA + nama produk. `compact` untuk bar atas di layar sempit. */
export function Brand({ size = "default" }: { size?: "default" | "large" | "compact" }) {
  const width = size === "large" ? 220 : size === "compact" ? 96 : 176;
  return (
    <div className={size === "compact" ? "flex items-center gap-2" : "grid gap-1.5"}>
      <Image src={logo} alt="UNISA — Universitas 'Aisyiyah Bandung" width={width} priority />
      <span className={`font-semibold text-unisa-green ${size === "large" ? "text-sm" : "text-[12.5px]"}`}>WhatsApp Hub</span>
    </div>
  );
}
