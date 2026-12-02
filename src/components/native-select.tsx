import type { ComponentProps } from "react";
import { cn } from "cn";

/**
 * Select bawaan browser bergaya UNISA. Dipakai di form dan filter yang dikirim lewat <form>:
 * bekerja tanpa JavaScript, terbaca pembaca layar, dan nilainya ikut terkirim apa adanya.
 */
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-10 w-full min-w-0 rounded-lg border border-unisa-control bg-unisa-surface px-3 text-sm text-unisa-text outline-none transition-colors focus-visible:border-unisa-green focus-visible:ring-3 focus-visible:ring-unisa-green/15 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
        className,
      )}
      {...props}
    />
  );
}
