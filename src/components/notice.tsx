import type { ReactNode } from "react";
import { cn } from "cn";

/** Pesan hasil aksi atau peringatan di dalam halaman. */
export function Notice({ tone, children, className }: { tone: "error" | "success" | "info" | "warning"; children: ReactNode; className?: string }) {
  const styles = {
    error: "border-unisa-danger/30 bg-unisa-danger-soft text-unisa-danger",
    success: "border-unisa-border-mint bg-unisa-mint text-unisa-accent",
    info: "border-unisa-border bg-unisa-surface text-unisa-text",
    warning: "border-unisa-gold/50 bg-unisa-gold-soft text-unisa-gold-text",
  }[tone];
  return (
    <p role={tone === "error" ? "alert" : "status"} className={cn("rounded-lg border px-3.5 py-2.5 text-[13px]", styles, className)}>
      {children}
    </p>
  );
}
