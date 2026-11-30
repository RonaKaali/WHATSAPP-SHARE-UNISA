import type { ComponentProps, ReactNode } from "react";

export function Field({ label, id, ...input }: { label: string; id: string } & ComponentProps<"input">) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      <input
        id={id}
        className="h-11 rounded-[10px] border border-input bg-white px-3.5 text-[15px] outline-none transition-colors focus:border-unisa-green focus:ring-3 focus:ring-unisa-green/15"
        {...input}
      />
    </div>
  );
}

export function SubmitButton({ children, pending }: { children: ReactNode; pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-11 w-full rounded-[10px] bg-unisa-green-dark px-4 text-[14px] font-bold text-white transition-colors hover:bg-unisa-green disabled:opacity-60"
    >
      {children}
    </button>
  );
}

export function FormMessage({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  const styles = tone === "error" ? "border-orange-200 bg-orange-50 text-unisa-danger" : "border-unisa-border-mint bg-unisa-mint text-unisa-green-dark";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`rounded-[10px] border px-3.5 py-2.5 text-[13px] ${styles}`}>
      {children}
    </p>
  );
}
