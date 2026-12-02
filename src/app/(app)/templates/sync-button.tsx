"use client";

import { useState, useTransition } from "react";
import { RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/notice";
import { syncTemplatesNow, type SyncNowResult } from "./actions";
import { useT } from "@/i18n/client";

export function SyncButton({ disabled }: { disabled: boolean }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<SyncNowResult | null>(null);
  return (
    <div className="grid justify-items-end gap-2">
      <Button
        size="lg"
        disabled={disabled || pending}
        onClick={() =>
          startTransition(async () => {
            setResult(await syncTemplatesNow());
          })
        }
      >
        <RefreshCcw className={pending ? "animate-spin motion-reduce:animate-none" : undefined} aria-hidden="true" />
        {pending ? t("Menyinkronkan…") : t("Sinkron sekarang")}
      </Button>
      {result ? (
        <div className="max-w-md">
          <Notice tone={result.ok ? "success" : "error"}>{t(result.message)}</Notice>
        </div>
      ) : null}
    </div>
  );
}
