import type { Metadata } from "next";
import { MessagesSquare } from "lucide-react";

export const metadata: Metadata = { title: "Inbox — UNISA WhatsApp Hub" };

export default function InboxPage() {
  return (
    <div className="grid flex-1 place-content-center justify-items-center gap-3 bg-unisa-cream px-6 text-center">
      <span className="grid size-12 place-items-center rounded-xl bg-unisa-surface text-unisa-accent">
        <MessagesSquare className="size-5" aria-hidden="true" />
      </span>
      <p className="font-semibold">Pilih Percakapan</p>
      <p className="max-w-[36ch] text-[13px] text-unisa-muted">Ambil Percakapan dari tab Menunggu staf untuk mulai membalas.</p>
    </div>
  );
}
