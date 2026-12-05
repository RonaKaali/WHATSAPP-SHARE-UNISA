import "server-only";
import type { Clock } from "@/server/adapters/clock";
import type { KirimdevClient } from "@/server/adapters/kirimdev";
import type { OpenRouterClient } from "@/server/adapters/openrouter";
import type { SystemDb } from "@/server/system-db";
import { deliverOutboundMessage } from "@/server/inbox/send";
import { CONTACT_TYPES, type ContactType } from "@/domain/contacts";
import { fillTemplate } from "@/domain/templates";
import {
  HANDOVER_NOTICE,
  HANDOVER_REASON,
  MAX_HISTORY,
  NON_TEXT_PROMPT,
  planAiTurn,
  type AiCampaign,
  type AiContact,
  type AiHistoryItem,
} from "@/domain/ai";
import { loadAiSettings, loadKnowledgeBase, runAi } from "./run";

export type AutoReplyOutcome =
  | { status: "skipped"; why: string }
  | { status: "reply" | "handover" | "opt_out"; messageId: string | null; reason: string | null; againInSeconds: number | null };

type Deps = { db: SystemDb; openrouter: OpenRouterClient | null; kirimdev: KirimdevClient | null; clock: Clock };

type ApplyResult = { status: string; message_id?: string | null; reason?: string | null; next_unanswered?: string | null };

/**
 * Simpan hasil giliran AI lalu kirim pesannya. Pesan selalu disimpan `pending` dengan Idempotency-Key lebih
 * dulu (apply_ai_outcome); gagal sementara dikirim ulang job `send_message` dengan kunci yang sama.
 */
async function applyOutcome(
  deps: Deps,
  conversationId: string,
  cutoff: string | null,
  action: "reply" | "handover" | "opt_out",
  opts: { text?: string | null; reason?: string | null; kind: string; debounceSeconds: number },
): Promise<AutoReplyOutcome> {
  const { data, error } = await deps.db.schema("pesan").rpc("apply_ai_outcome", {
    p_conversation_id: conversationId,
    p_cutoff: cutoff,
    p_action: action,
    p_text: opts.text ?? null,
    p_reason: opts.reason ?? null,
    p_kind: opts.kind,
    p_now: deps.clock.now().toISOString(),
  });
  if (error) throw new Error(`Hasil AI gagal disimpan: ${error.message}`);
  const r = data as ApplyResult;
  if (r.status === "skipped") return { status: "skipped", why: "Percakapan sudah ditangani staf atau sudah dibalas." };
  if (r.message_id) await deliverOutboundMessage({ db: deps.db, kirimdev: deps.kirimdev, clock: deps.clock, messageId: r.message_id });
  return {
    status: r.status as "reply" | "handover" | "opt_out",
    messageId: r.message_id ?? null,
    reason: r.reason ?? null,
    // Pesan Kontak datang saat AI sedang bekerja: jawab di giliran berikutnya.
    againInSeconds: r.next_unanswered ? Math.max(opts.debounceSeconds, 1) : null,
  };
}

/** Kirim pesan AI yang tersimpan tetapi belum terkirim (job sebelumnya berhenti di tengah jalan). */
async function deliverLeftovers(deps: Deps, conversationId: string) {
  const { data, error } = await deps.db
    .schema("pesan").from("messages")
    .select("id")
    .eq("conversation_id", conversationId)
    .eq("status", "pending")
    .in("sender", ["ai", "system"])
    .not("raw->>ai_kind", "is", null);
  if (error) throw new Error(`Pesan AI tertunda gagal dimuat: ${error.message}`);
  for (const m of data ?? []) await deliverOutboundMessage({ db: deps.db, kirimdev: deps.kirimdev, clock: deps.clock, messageId: m.id });
}

async function loadContact(db: SystemDb, contactId: string): Promise<AiContact> {
  const { data, error } = await db.schema("kontak").from("contacts").select("name, contact_type, cohort_year, study_programs(name, level)").eq("id", contactId).single();
  if (error || !data) throw new Error(`Kontak gagal dimuat: ${error?.message ?? "tidak ditemukan"}`);
  const program = data.study_programs as { name: string; level: string } | null;
  return {
    name: data.name,
    type: (CONTACT_TYPES as readonly string[]).includes(data.contact_type) ? (data.contact_type as ContactType) : "unknown",
    studyProgram: program ? `${program.level} ${program.name}` : null,
    cohortYear: data.cohort_year,
  };
}

/** Atribusi Kampanye: Kampanye terakhir yang diterima Kontak dalam `attribution_days`. */
async function loadCampaign(db: SystemDb, contactId: string, now: Date, attributionDays: number): Promise<AiCampaign | null> {
  const since = new Date(now.getTime() - attributionDays * 86_400_000).toISOString();
  const { data: recipient, error } = await db
    .schema("kampanye").from("campaign_recipients")
    .select("campaign_id, resolved_params")
    .eq("contact_id", contactId)
    .in("status", ["sent", "delivered", "read"])
    .gt("sent_at", since)
    .lte("sent_at", now.toISOString())
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Atribusi Kampanye gagal dimuat: ${error.message}`);
  if (!recipient) return null;
  const { data: c } = await db.schema("kampanye").from("campaigns").select("name, kind, ai_brief, template_id").eq("id", recipient.campaign_id).maybeSingle();
  if (!c) return null;
  const { data: t } = c.template_id ? await db.schema("pesan").from("templates").select("body_text").eq("id", c.template_id).maybeSingle() : { data: null };
  const params = Array.isArray(recipient.resolved_params) ? recipient.resolved_params.map(String) : [];
  return { name: c.name, kind: c.kind === "informasi" ? "informasi" : "promosi", brief: c.ai_brief, templateText: t ? fillTemplate(t.body_text, params) : null };
}

/**
 * Satu giliran Balasan AI Otomatis untuk satu Percakapan (dipanggil job `ai_reply`).
 * Konteks hanya berisi data Kontak ini, Knowledge Base aktif, dan Kampanye yang diatribusikan.
 */
export async function runAutoReply(deps: Deps & { conversationId: string }): Promise<AutoReplyOutcome> {
  const { db, clock, conversationId } = deps;
  await deliverLeftovers(deps, conversationId);

  const { data: s, error: settingsError } = await db.schema("sistem").from("ai_settings").select("auto_reply_enabled, debounce_seconds, attribution_days").single();
  if (settingsError || !s) throw new Error("Pengaturan AI gagal dimuat.");
  if (!s.auto_reply_enabled) return { status: "skipped", why: "Balasan otomatis mati." };

  const { data: conv, error: convError } = await db.schema("pesan").from("conversations").select("id, mode, assigned_to, unanswered_since, contact_id").eq("id", conversationId).maybeSingle();
  if (convError) throw new Error(`Percakapan gagal dimuat: ${convError.message}`);
  if (!conv) return { status: "skipped", why: "Percakapan tidak ada." };
  if (conv.mode !== "ai" || conv.assigned_to) return { status: "skipped", why: "Percakapan ditangani staf." };
  if (!conv.unanswered_since) return { status: "skipped", why: "Tidak ada pesan yang belum dibalas." };

  const { data: latest, error: latestError } = await db
    .schema("pesan").from("messages")
    .select("id, type, body, provider_timestamp")
    .eq("conversation_id", conversationId)
    .eq("direction", "inbound")
    .gte("provider_timestamp", conv.unanswered_since)
    .order("provider_timestamp", { ascending: true })
    .order("created_at", { ascending: true });
  if (latestError) throw new Error(`Pesan masuk gagal dimuat: ${latestError.message}`);
  if (!latest || latest.length === 0) return { status: "skipped", why: "Tidak ada pesan yang belum dibalas." };
  const cutoff = latest[latest.length - 1]!.provider_timestamp;

  const { data: lastAi } = await db
    .schema("pesan").from("messages")
    .select("raw")
    .eq("conversation_id", conversationId)
    .eq("sender", "ai")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const lastAiKind = (lastAi?.raw as { ai_kind?: unknown } | null)?.ai_kind;

  const debounceSeconds = s.debounce_seconds;
  const plan = planAiTurn(latest, typeof lastAiKind === "string" ? lastAiKind : null);
  if (plan.kind === "ignore") return { status: "skipped", why: "Hanya reaksi emoji." };
  if (plan.kind === "handover") return applyOutcome(deps, conversationId, cutoff, "handover", { text: HANDOVER_NOTICE, reason: plan.reason, kind: "handover_notice", debounceSeconds });
  if (plan.kind === "non_text_prompt") return applyOutcome(deps, conversationId, cutoff, "reply", { text: NON_TEXT_PROMPT, kind: "non_text_prompt", debounceSeconds });

  const latestIds = new Set(latest.map((m) => m.id));
  const { data: past, error: pastError } = await db
    .schema("pesan").from("messages")
    .select("id, direction, body, status")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(MAX_HISTORY * 3);
  if (pastError) throw new Error(`Riwayat Percakapan gagal dimuat: ${pastError.message}`);
  const history: AiHistoryItem[] = (past ?? [])
    .filter((m) => !latestIds.has(m.id) && m.status !== "failed" && m.body && m.body.trim() !== "")
    .slice(0, MAX_HISTORY)
    .reverse()
    .map((m) => ({ from: m.direction === "inbound" ? "contact" : "unisa", text: m.body! }));

  const [settings, kb, contact, campaign] = await Promise.all([
    loadAiSettings(db),
    loadKnowledgeBase(db),
    loadContact(db, conv.contact_id),
    loadCampaign(db, conv.contact_id, clock.now(), s.attribution_days),
  ]);
  const r = await runAi({ db, openrouter: deps.openrouter, settings, kb, contact, campaign, history, latest: plan.texts, conversationId });

  // OpenRouter gagal setelah retry, atau output tidak valid: Pengalihan ke Staf alasan Error AI.
  const decision = r.decision;
  if (decision.kind === "reply") return applyOutcome(deps, conversationId, cutoff, "reply", { text: decision.text, kind: "reply", debounceSeconds });
  if (decision.kind === "opt_out") return applyOutcome(deps, conversationId, cutoff, "opt_out", { kind: "opt_out_confirmation", debounceSeconds });
  return applyOutcome(deps, conversationId, cutoff, "handover", { text: decision.notice, reason: decision.reason, kind: "handover_notice", debounceSeconds });
}

/** Percobaan terakhir job gagal karena error tak terduga: jangan biarkan Kontak menunggu tanpa staf. */
export async function handoverAfterFailure(deps: Deps & { conversationId: string }): Promise<void> {
  const { data: s } = await deps.db.schema("sistem").from("ai_settings").select("debounce_seconds").single();
  await applyOutcome(deps, deps.conversationId, null, "handover", {
    text: HANDOVER_NOTICE,
    reason: HANDOVER_REASON.aiError,
    kind: "handover_notice",
    debounceSeconds: s?.debounce_seconds ?? 8,
  });
}
