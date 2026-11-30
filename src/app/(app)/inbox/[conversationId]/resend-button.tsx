"use client";

import { useState, useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { resendMessage } from "../actions";

export function ResendButton({ messageId, conversationId }: { messageId: string; conversationId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await resendMessage(messageId, conversationId);
            setError(r.ok ? null : r.message);
          })
        }
        className="inline-flex items-center gap-1 font-semibold text-white underline underline-offset-2 disabled:opacity-60"
      >
        <RotateCcw className="size-3" aria-hidden="true" /> {pending ? "Mengirim ulang…" : "Kirim ulang"}
      </button>
      {error ? <span role="alert">{error}</span> : null}
    </span>
  );
}
