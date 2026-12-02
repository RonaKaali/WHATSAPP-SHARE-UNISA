import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Nunito } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], weight: ["600", "700", "800"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "UNISA WhatsApp Hub",
  description: "Promosi kampus dan informasi Mahasiswa Baru Universitas 'Aisyiyah Bandung via WhatsApp",
};

/** Mode gelap adalah bawaan; mode terang dan sidebar ciut dipasang sebelum halaman tergambar, agar tidak berkedip. */
const PREFERENCE_SCRIPT = `(function(){try{var d=document.documentElement;if(localStorage.getItem("unisa-tema")==="terang")d.classList.remove("dark");if(localStorage.getItem("unisa-sidebar")==="ciut")d.setAttribute("data-sidebar","ciut")}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" suppressHydrationWarning className={cn("dark h-full antialiased font-sans", inter.variable, nunito.variable, jetbrains.variable)}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFERENCE_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans text-sm">{children}</body>
    </html>
  );
}
