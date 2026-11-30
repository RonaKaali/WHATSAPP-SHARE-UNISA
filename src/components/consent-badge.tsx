import { CONSENT_LABEL, type ConsentStatus } from "@/domain/contacts";
import { cn } from "cn";

const STYLE: Record<ConsentStatus, string> = {
  opted_in: "border-unisa-border-mint bg-unisa-mint text-unisa-green-dark",
  opted_out: "border-orange-200 bg-orange-50 text-unisa-danger",
  unknown: "border-unisa-border bg-white text-unisa-muted",
};

/** Badge Persetujuan: Setuju / Berhenti Berlangganan / Belum ada data. */
export function ConsentBadge({ status, className }: { status: ConsentStatus; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold", STYLE[status], className)}>
      {CONSENT_LABEL[status]}
    </span>
  );
}
