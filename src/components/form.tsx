import type { ComponentProps, ReactNode } from "react";

/** Kolom isian halaman masuk (gaya .tpl-input). */
export function Field({ label, id, ...input }: { label: string; id: string } & ComponentProps<"input">) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      <input
        id={id}
        className="h-11 rounded-lg border border-unisa-control bg-unisa-surface px-4 text-[14px] text-unisa-text outline-none transition-colors focus:border-unisa-green focus:ring-3 focus:ring-unisa-green/15"
        {...input}
      />
    </div>
  );
}

/** Tombol kirim halaman masuk (gaya .tpl-login-submit-btn). */
export function SubmitButton({ children, pending }: { children: ReactNode; pending: boolean }) {
  return (
    <button type="submit" disabled={pending} className="unisa-submit h-11 w-full rounded-lg px-4 text-[14px] font-semibold transition-colors disabled:opacity-60">
      {children}
    </button>
  );
}

export function FormMessage({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  const styles = tone === "error" ? "border-unisa-danger/30 bg-unisa-danger-soft text-unisa-danger" : "border-unisa-border-mint bg-unisa-mint text-unisa-accent";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`rounded-lg border px-3.5 py-2.5 text-[13px] ${styles}`}>
      {children}
    </p>
  );
}
