import { Brand, UnisaEmblem } from "@/components/brand";
import { ThemeToggle } from "@/components/preference-toggles";
import { LanguageToggle } from "@/components/language-toggle";
import { T } from "@/i18n/client";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-screen grid-cols-[minmax(0,5fr)_minmax(0,6fr)] max-[900px]:grid-cols-1">
      <section className="unisa-batik flex flex-col justify-between px-12 py-12 text-white max-[900px]:hidden">
        <div className="flex items-center gap-2.5">
          <UnisaEmblem size={40} className="size-10 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]" />
          <div>
            <div className="font-heading text-[15px] font-extrabold">UNISA Bandung</div>
            <div className="text-xs text-unisa-sage">WhatsApp Hub</div>
          </div>
        </div>
        <div className="grid max-w-[30rem] gap-4">
          <span className="w-fit rounded-full bg-unisa-green/22 px-2.5 py-0.5 text-xs font-semibold text-unisa-lime"><T>{"WhatsApp resmi UNISA Bandung"}</T></span>
          <p className="font-heading text-[34px] leading-[1.15] font-extrabold">
            <T>{"Satu nomor WhatsApp resmi untuk Calon Mahasiswa dan Mahasiswa Baru UNISA Bandung."}</T></p>
          <p className="text-[15px] leading-relaxed text-unisa-nav">
            <T>{"Kelola Kontak, kirim Kampanye kepada yang sudah Setuju, dan tangani percakapan bersama Staf CS."}</T></p>
        </div>
        <p className="text-[12.5px] text-unisa-sage"><T>{"Universitas ‘Aisyiyah Bandung"}</T></p>
      </section>
      <section className="unisa-page-glow relative grid place-items-center bg-unisa-bg px-6 py-12">
        <div className="absolute top-5 right-5 flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle />
        </div>
        <div className="w-full max-w-[380px]">
          <div className="mb-10">
            <Brand size="large" />
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
