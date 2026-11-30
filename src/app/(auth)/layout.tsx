import { Brand } from "@/components/brand";

function Leaf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 200" className={className} aria-hidden="true">
      <path d="M60 4C96 52 112 98 100 140c-8 30-26 50-40 56C46 190 28 170 20 140 8 98 24 52 60 4Z" fill="currentColor" />
    </svg>
  );
}

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-screen grid-cols-[minmax(0,5fr)_minmax(0,6fr)] max-[900px]:grid-cols-1">
      <section className="relative isolate flex flex-col justify-between overflow-hidden bg-unisa-green-deep px-12 py-12 text-white max-[900px]:hidden">
        <Leaf className="pointer-events-none absolute -right-16 bottom-[-60px] -z-10 h-[520px] rotate-[18deg] text-unisa-lime/10 max-[900px]:h-[260px]" />
        <Leaf className="pointer-events-none absolute top-24 right-40 -z-10 h-[120px] -rotate-[24deg] text-white/6 max-[900px]:hidden" />
        <p className="text-[13px] font-semibold text-unisa-lime">WhatsApp Hub UNISA Bandung</p>
        <div className="grid max-w-[30rem] gap-4 max-[900px]:hidden">
          <p className="text-[34px] leading-[1.15] font-bold tracking-[-0.02em]">
            Satu nomor WhatsApp resmi untuk Calon Mahasiswa dan Mahasiswa Baru UNISA Bandung.
          </p>
          <p className="text-[15px] leading-relaxed text-white/70">
            Kelola Kontak, kirim Kampanye kepada yang sudah Setuju, dan tangani percakapan bersama Staf CS.
          </p>
        </div>
        <p className="text-[12.5px] text-white/50 max-[900px]:hidden">Universitas &lsquo;Aisyiyah Bandung</p>
      </section>
      <section className="grid place-items-center bg-white px-6 py-12">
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
