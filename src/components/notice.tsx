import type { ReactNode } from "react";
import { cn } from "cn";

/** Pesan hasil aksi atau peringatan di dalam halaman. */
export function Notice({ tone, children, className }: { tone: "error" | "success" | "info" | "warning"; children: ReactNode; className?: string }) {
  const styles = {
    error: "border-orange-200 bg-orange-50 text-unisa-danger",
    success: "border-unisa-border-mint bg-unisa-mint text-unisa-green-dark",
    info: "border-unisa-border bg-white text-unisa-text",
    warning: "border-unisa-gold/50 bg-unisa-gold-soft text-[#6d5610]",
  }[tone];
  return (
    <p role={tone === "error" ? "alert" : "status"} className={cn("rounded-[10px] border px-3.5 py-2.5 text-[13px]", styles, className)}>
      {children}
    </p>
  );
}
