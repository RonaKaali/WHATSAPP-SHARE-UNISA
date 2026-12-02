import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Nunito } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { I18nProvider } from "@/i18n/client";
import { getLocale, getT } from "@/i18n/server";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], weight: ["600", "700", "800"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: "UNISA WhatsApp Hub",
    description: t("Promosi kampus dan informasi Mahasiswa Baru Universitas 'Aisyiyah Bandung via WhatsApp"),
  };
}

/** Mode gelap adalah bawaan; mode terang dan sidebar ciut dipasang sebelum halaman tergambar, agar tidak berkedip. */
const PREFERENCE_SCRIPT = `(function(){try{var d=document.documentElement;if(localStorage.getItem("unisa-tema")==="terang")d.classList.remove("dark");if(localStorage.getItem("unisa-sidebar")==="ciut")d.setAttribute("data-sidebar","ciut")}catch(e){}})()`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} suppressHydrationWarning className={cn("dark h-full antialiased font-sans", inter.variable, nunito.variable, jetbrains.variable)}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFERENCE_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans text-sm">
        <I18nProvider locale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
