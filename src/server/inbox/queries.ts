import "server-only";
import { createClient } from "@/lib/supabase/server";
import { asContactType, type ContactType } from "@/domain/contacts";
import { AI_STUCK_MINUTES } from "@/domain/inbox";
import { isMessageStatus, type MessageStatus } from "@/domain/message-status";

/** Kueri Inbox memakai klien pengguna yang login (RLS: hanya pengguna aktif yang bisa membaca). */

export type ConversationSummary = {
  id: string;
  mode: "ai" | "human";
  status: "open" | "resolved";
  lastMessageAt: string;
  unansweredSince: string | null;
  handoverReason: string | null;
  assignedTo: string | null;
  contact: { id: string; name: string; phoneE164: string; contactType: ContactType };
  preview: { type: string; body: string | null; direction: "inbound" | "outbound"; sender: string } | null;
};

export type InboxLists = { menunggu: ConversationSummary[]; saya: ConversationSummary[]; semua: ConversationSummary[] | null };

export const INBOX_PAGE_SIZE = 50;

const SUMMARY_COLUMNS = "id, mode, status, last_message_at, unanswered_since, handover_reason, assigned_to, contact_id" as const;

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function withPreviews(supabase: Supabase, rows: Awaited<ReturnType<typeof baseQuery>>["data"]): Promise<ConversationSummary[]> {
  const list = rows ?? [];
  const previews = new Map<string, ConversationSummary["preview"]>();
  const ids = list.map((c) => c.id);
  // Kontak ada di schema `kontak`, Percakapan di `pesan`: dibaca terpisah lalu digabung.
  const contacts = new Map<string, ConversationSummary["contact"]>();
  const contactIds = [...new Set(list.map((c) => c.contact_id))];
  if (contactIds.length > 0) {
    const { data, error } = await supabase.schema("kontak").from("contacts").select("id, name, phone_e164, contact_type").in("id", contactIds);
    if (error) throw new Error("Daftar Percakapan gagal dimuat.");
    for (const ct of data ?? []) contacts.set(ct.id, { id: ct.id, name: ct.name, phoneE164: ct.phone_e164, contactType: asContactType(ct.contact_type) });
  }
  if (ids.length > 0) {
    const { data: messages } = await supabase
      .schema("pesan").from("messages")
      .select("conversation_id, type, body, direction, sender, provider_timestamp, created_at")
      .in("conversation_id", ids)
      .order("created_at", { ascending: false })
      .limit(ids.length * 4);
    for (const m of messages ?? []) {
      if (!previews.has(m.conversation_id)) {
        previews.set(m.conversation_id, { type: m.type, body: m.body, direction: m.direction === "outbound" ? "outbound" : "inbound", sender: m.sender });
      }
    }
  }
  return list.flatMap((c) => {
    const contact = contacts.get(c.contact_id);
    if (!contact) return [];
    return [{
    id: c.id,
    mode: c.mode === "human" ? "human" : "ai",
    status: c.status === "resolved" ? "resolved" : "open",
    lastMessageAt: c.last_message_at,
    unansweredSince: c.unanswered_since,
    handoverReason: c.handover_reason,
    assignedTo: c.assigned_to,
    contact,
    preview: previews.get(c.id) ?? null,
    }];
  });
}

function baseQuery(supabase: Supabase) {
  return supabase.schema("pesan").from("conversations").select(SUMMARY_COLUMNS).limit(INBOX_PAGE_SIZE);
}

/**
 * Tiga tab Inbox. "Menunggu staf": belum dipegang siapa pun dan belum dibalas, pesan masuk terlama dulu.
 * Balasan AI Otomatis mati: Percakapan Mode AI yang belum dibalas ikut masuk. Menyala: hanya yang ditangani
 * staf, ditambah Percakapan Mode AI yang belum dibalas AI lebih dari AI_STUCK_MINUTES (mis. runner berhenti).
 */
export async function listInbox(userId: string, isAdmin: boolean): Promise<InboxLists> {
  const supabase = await createClient();

  const { data: settings } = await supabase.schema("sistem").from("ai_settings").select("auto_reply_enabled").maybeSingle();
  let waiting = baseQuery(supabase).eq("status", "open").is("assigned_to", null).not("unanswered_since", "is", null);
  if (settings?.auto_reply_enabled) {
    const stuckBefore = new Date(Date.now() - AI_STUCK_MINUTES * 60_000).toISOString();
    waiting = waiting.or(`mode.eq.human,unanswered_since.lt.${stuckBefore}`);
  }
  const mine = baseQuery(supabase).eq("assigned_to", userId).eq("status", "open").order("last_message_at", { ascending: false });
  const all = isAdmin ? baseQuery(supabase).order("last_message_at", { ascending: false }).order("id") : null;

  const [w, m, a] = await Promise.all([waiting.order("unanswered_since", { ascending: true }).order("id"), mine, all]);
  if (w.error || m.error || a?.error) throw new Error("Daftar Percakapan gagal dimuat.");
  const [menunggu, saya, semua] = await Promise.all([withPreviews(supabase, w.data), withPreviews(supabase, m.data), a ? withPreviews(supabase, a.data) : null]);
  return { menunggu, saya, semua };
}

export type ConversationMessage = {
  id: string;
  direction: "inbound" | "outbound";
  sender: string;
  type: string;
  body: string | null;
  at: string;
  status: MessageStatus | null;
  errorCode: string | null;
  sentByName: string | null;
};

export type TemplateOption = { id: string; name: string; language: string; category: string | null; bodyText: string | null; variableCount: number };

export type ConversationDetail = {
  id: string;
  mode: "ai" | "human";
  status: "open" | "resolved";
  handoverReason: string | null;
  assignedTo: { id: string; name: string } | null;
  contact: {
    id: string;
    name: string;
    phoneE164: string;
    contactType: ContactType;
    lastInboundAt: string | null;
    consentStatus: string;
    consentAt: string | null;
    consentSource: string | null;
    cohortYear: number | null;
    studyProgram: string | null;
    labels: string[];
  };
  account: { name: string; displayNumber: string };
  messages: ConversationMessage[];
  templates: TemplateOption[];
};

const THREAD_LIMIT = 200;

export async function getConversation(id: string): Promise<ConversationDetail | null> {
  const supabase = await createClient();
  const { data: c, error } = await supabase
    .schema("pesan").from("conversations")
    .select(
      "id, mode, status, handover_reason, whatsapp_account_id, assigned_to, contact_id, whatsapp_accounts!inner(name, display_number)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Percakapan gagal dimuat.");
  if (!c) return null;
  // Kontak ada di schema `kontak`: dibaca terpisah.
  const { data: contactRow, error: contactError } = await supabase
    .schema("kontak")
    .from("contacts")
    .select(
      "id, name, phone_e164, contact_type, last_inbound_at, consent_status, consent_at, consent_source, cohort_year, study_programs(name, level), contact_labels(labels(name))",
    )
    .eq("id", c.contact_id)
    .maybeSingle();
  if (contactError) throw new Error("Percakapan gagal dimuat.");
  if (!contactRow) return null;
  const conv = { ...c, contacts: contactRow } as unknown as {
    id: string;
    mode: string;
    status: string;
    handover_reason: string | null;
    whatsapp_account_id: string;
    assigned_to: string | null;
    contacts: {
      id: string;
      name: string;
      phone_e164: string;
      contact_type: string;
      last_inbound_at: string | null;
      consent_status: string;
      consent_at: string | null;
      consent_source: string | null;
      cohort_year: number | null;
      study_programs: { name: string; level: string } | null;
      contact_labels: { labels: { name: string } | null }[];
    };
    whatsapp_accounts: { name: string; display_number: string };
  };

  const [{ data: rows, error: messagesError }, { data: templates }] = await Promise.all([
    supabase
      .schema("pesan").from("messages")
      .select("id, direction, sender, type, body, status, error_code, provider_timestamp, created_at, sent_by_user_id")
      .eq("conversation_id", id)
      .order("created_at", { ascending: false })
      .limit(THREAD_LIMIT),
    supabase
      .schema("pesan").from("templates")
      .select("id, name, language, category, body_text, variable_count")
      .eq("whatsapp_account_id", conv.whatsapp_account_id)
      .eq("available", true)
      .order("name"),
  ]);
  if (messagesError) throw new Error("Pesan gagal dimuat.");

  // Staf CS tidak bisa membaca profil staf lain lewat RLS; nama tampilan diambil lewat staff_names.
  const staffIds = [...new Set([conv.assigned_to, ...(rows ?? []).map((m) => m.sent_by_user_id)].filter((v): v is string => Boolean(v)))];
  const names = new Map<string, string>();
  if (staffIds.length > 0) {
    const { data: staff } = await supabase.schema("pengguna").rpc("staff_names", { p_ids: staffIds });
    for (const s of staff ?? []) names.set(s.id, s.name);
  }

  const ct = conv.contacts;
  return {
    id: conv.id,
    mode: conv.mode === "human" ? "human" : "ai",
    status: conv.status === "resolved" ? "resolved" : "open",
    handoverReason: conv.handover_reason,
    assignedTo: conv.assigned_to ? { id: conv.assigned_to, name: names.get(conv.assigned_to) ?? "staf lain" } : null,
    contact: {
      id: ct.id,
      name: ct.name,
      phoneE164: ct.phone_e164,
      contactType: asContactType(ct.contact_type),
      lastInboundAt: ct.last_inbound_at,
      consentStatus: ct.consent_status,
      consentAt: ct.consent_at,
      consentSource: ct.consent_source,
      cohortYear: ct.cohort_year,
      studyProgram: ct.study_programs ? `${ct.study_programs.level} ${ct.study_programs.name}` : null,
      labels: ct.contact_labels.map((l) => l.labels?.name).filter((n): n is string => Boolean(n)),
    },
    account: { name: conv.whatsapp_accounts.name, displayNumber: conv.whatsapp_accounts.display_number },
    messages: (rows ?? [])
      .map((m) => ({
        id: m.id,
        direction: m.direction === "outbound" ? ("outbound" as const) : ("inbound" as const),
        sender: m.sender,
        type: m.type,
        body: m.body,
        // Pesan keluar memakai waktu simpan; pesan masuk memakai waktu dari WhatsApp.
        at: m.provider_timestamp ?? m.created_at,
        status: isMessageStatus(m.status) ? m.status : null,
        errorCode: m.error_code,
        sentByName: m.sent_by_user_id ? (names.get(m.sent_by_user_id) ?? null) : null,
      }))
      .sort((a, b) => a.at.localeCompare(b.at)),
    templates: (templates ?? []).map((t) => ({ id: t.id, name: t.name, language: t.language, category: t.category, bodyText: t.body_text, variableCount: t.variable_count })),
  };
}
