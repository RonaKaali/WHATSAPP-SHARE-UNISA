import type { ComponentProps } from "react";
import { cn } from "cn";

/** Kolom teks panjang dengan gaya yang sama dengan Input. */
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "min-h-[96px] w-full resize-y rounded-lg border border-unisa-control bg-unisa-surface px-3.5 py-2.5 text-[14px] leading-relaxed text-unisa-text placeholder:text-unisa-muted outline-none focus-visible:border-unisa-green focus-visible:ring-3 focus-visible:ring-unisa-green/15 aria-invalid:border-unisa-danger",
        className,
      )}
      {...props}
    />
  );
}
