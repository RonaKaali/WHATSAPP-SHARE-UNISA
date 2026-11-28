import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "UNISA WhatsApp Hub",
  description: "Promosi kampus dan informasi Mahasiswa Baru Universitas 'Aisyiyah Bandung via WhatsApp",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={cn("h-full antialiased font-sans", jakarta.variable)}>
      <body className="min-h-full font-sans text-sm">{children}</body>
    </html>
  );
}
