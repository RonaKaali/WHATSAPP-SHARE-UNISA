"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Memuat ulang data halaman saat ada perubahan di tabel (Supabase Realtime). Data tetap dibaca lewat server
 * dengan RLS; event ini hanya pemicu. Beberapa event dalam 400 ms digabung jadi satu refresh.
 */
type Watched =
  | { schema?: "pesan"; table: "conversations" | "messages" }
  | { schema: "kampanye"; table: "campaigns" | "campaign_recipients" };

export function RealtimeRefresh({ schema = "pesan", table, filter, delayMs = 400 }: Watched & { filter?: string; delayMs?: number }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`rt-${schema}-${table}-${filter ?? "all"}`)
      .on("postgres_changes", { event: "*", schema, table, ...(filter ? { filter } : {}) }, () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => router.refresh(), delayMs);
      })
      .subscribe();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      void supabase.removeChannel(channel);
    };
  }, [router, schema, table, filter, delayMs]);

  return null;
}
