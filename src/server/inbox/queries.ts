import "server-only";
import { createClient } from "@/lib/supabase/server";
import { asContactType, type ContactType } from "@/domain/contacts";

/** Kueri Inbox memakai klien pengguna yang login (RLS: hanya pengguna aktif yang bisa membaca). */

export type ConversationSummary = {
  id: string;
  mode: "ai" | "human";
  status: "open" | "resolved";
  lastMessageAt: string;
  contact: { id: string; name: string; phoneE164: string; contactType: ContactType };
  preview: { type: string; body: string | null; direction: "inbound" | "outbound" } | null;
};

export const INBOX_PAGE_SIZE = 50;

export async function listConversations(): Promise<ConversationSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .select("id, mode, status, last_message_at, contacts!inner(id, name, phone_e164, contact_type)")
    .order("last_message_at", { ascending: false })
    .order("id")
    .limit(INBOX_PAGE_SIZE);
  if (error) throw new Error("Daftar Percakapan gagal dimuat.");

  // Pesan terakhir per Percakapan untuk cuplikan.
  const previews = new Map<string, ConversationSummary["preview"]>();
  const ids = data.map((c) => c.id);
  if (ids.length > 0) {
    const { data: messages } = await supabase
      .from("messages")
      .select("conversation_id, type, body, direction, provider_timestamp, created_at")
      .in("conversation_id", ids)
      .order("provider_timestamp", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(ids.length * 3);
    for (const m of messages ?? []) {
      if (!previews.has(m.conversation_id)) {
        previews.set(m.conversation_id, { type: m.type, body: m.body, direction: m.direction === "outbound" ? "outbound" : "inbound" });
      }
    }
  }

  return data.map((c) => ({
    id: c.id,
    mode: c.mode === "human" ? "human" : "ai",
    status: c.status === "resolved" ? "resolved" : "open",
    lastMessageAt: c.last_message_at,
    contact: { id: c.contacts.id, name: c.contacts.name, phoneE164: c.contacts.phone_e164, contactType: asContactType(c.contacts.contact_type) },
    preview: previews.get(c.id) ?? null,
  }));
}

export type ConversationMessage = {
  id: string;
  direction: "inbound" | "outbound";
  sender: string;
  type: string;
  body: string | null;
  at: string;
};

export type ConversationDetail = {
  id: string;
  mode: "ai" | "human";
  status: "open" | "resolved";
  handoverReason: string | null;
  contact: { id: string; name: string; phoneE164: string; contactType: ContactType; lastInboundAt: string | null };
  account: { name: string; displayNumber: string };
  messages: ConversationMessage[];
};

const THREAD_LIMIT = 200;

export async function getConversation(id: string): Promise<ConversationDetail | null> {
  const supabase = await createClient();
  const { data: c, error } = await supabase
    .from("conversations")
    .select("id, mode, status, handover_reason, contacts!inner(id, name, phone_e164, contact_type, last_inbound_at), whatsapp_accounts!inner(name, display_number)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Percakapan gagal dimuat.");
  if (!c) return null;

  const { data: rows, error: messagesError } = await supabase
    .from("messages")
    .select("id, direction, sender, type, body, provider_timestamp, created_at")
    .eq("conversation_id", id)
    .order("provider_timestamp", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(THREAD_LIMIT);
  if (messagesError) throw new Error("Pesan gagal dimuat.");

  return {
    id: c.id,
    mode: c.mode === "human" ? "human" : "ai",
    status: c.status === "resolved" ? "resolved" : "open",
    handoverReason: c.handover_reason,
    contact: {
      id: c.contacts.id,
      name: c.contacts.name,
      phoneE164: c.contacts.phone_e164,
      contactType: asContactType(c.contacts.contact_type),
      lastInboundAt: c.contacts.last_inbound_at,
    },
    account: { name: c.whatsapp_accounts.name, displayNumber: c.whatsapp_accounts.display_number },
    messages: rows
      .map((m) => ({
        id: m.id,
        direction: m.direction === "outbound" ? ("outbound" as const) : ("inbound" as const),
        sender: m.sender,
        type: m.type,
        body: m.body,
        at: m.provider_timestamp ?? m.created_at,
      }))
      .reverse(),
  };
}
