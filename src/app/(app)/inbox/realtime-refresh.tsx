"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Memuat ulang data halaman saat ada perubahan di tabel (Supabase Realtime). Data tetap dibaca lewat server
 * dengan RLS; event ini hanya pemicu. Beberapa event dalam 400 ms digabung jadi satu refresh.
 */
export function RealtimeRefresh({ table, filter }: { table: "conversations" | "messages"; filter?: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`rt-${table}-${filter ?? "all"}`)
      .on("postgres_changes", { event: "*", schema: "public", table, ...(filter ? { filter } : {}) }, () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => router.refresh(), 400);
      })
      .subscribe();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      void supabase.removeChannel(channel);
    };
  }, [router, table, filter]);

  return null;
}
