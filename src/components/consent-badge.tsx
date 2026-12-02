import { CONSENT_LABEL, type ConsentStatus } from "@/domain/contacts";
import { cn } from "cn";

const STYLE: Record<ConsentStatus, string> = {
  opted_in: "border-transparent bg-unisa-mint text-unisa-accent",
  opted_out: "border-transparent bg-unisa-danger-soft text-unisa-danger",
  unknown: "border-unisa-border bg-unisa-surface text-unisa-muted",
};

/** Badge Persetujuan: Setuju / Berhenti Berlangganan / Belum ada data. */
export function ConsentBadge({ status, className }: { status: ConsentStatus; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold", STYLE[status], className)}>
      {CONSENT_LABEL[status]}
    </span>
  );
}
