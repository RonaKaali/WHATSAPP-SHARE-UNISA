import "server-only";
import type { OpenRouterClient } from "@/server/adapters/openrouter";
import { AI_TIMEOUT_MS } from "@/server/adapters/openrouter-http";
import type { SystemDb } from "@/server/system-db";
import {
  HANDOVER_NOTICE,
  HANDOVER_REASON,
  asFaqCategory,
  buildAiMessages,
  decideAiAction,
  parseAiOutput,
  type AiCampaign,
  type AiContact,
  type AiDecision,
  type AiHistoryItem,
  type AiOutput,
  type KnowledgeBase,
} from "@/domain/ai";

export type AiSettingsForRun = {
  model: string;
  styleInstructions: string;
  confidenceThreshold: number;
  registrationUrl: string | null;
};

export async function loadAiSettings(db: SystemDb): Promise<AiSettingsForRun> {
  const { data, error } = await db.schema("sistem").from("ai_settings").select("model, style_instructions, confidence_threshold, registration_url").single();
  if (error || !data) throw new Error("Pengaturan AI gagal dimuat.");
  return {
    model: data.model,
    styleInstructions: data.style_instructions,
    confidenceThreshold: Number(data.confidence_threshold),
    registrationUrl: data.registration_url,
  };
}

/** Knowledge Base yang masuk konteks AI: hanya FAQ, catatan, dan Program Studi yang aktif. */
export async function loadKnowledgeBase(db: SystemDb): Promise<KnowledgeBase> {
  const [programs, faqs, notes] = await Promise.all([
    db.schema("kontak").from("study_programs").select("name, level, faculty, ai_description").eq("is_active", true).order("level").order("name"),
    db.schema("sistem").from("faqs").select("category, question, answer").eq("is_active", true).order("category").order("created_at"),
    db.schema("sistem").from("knowledge_notes").select("title, body").eq("is_active", true).order("created_at"),
  ]);
  if (programs.error || faqs.error || notes.error) throw new Error("Knowledge Base gagal dimuat.");
  return {
    programs: (programs.data ?? []).map((p) => ({ name: p.name, level: p.level, faculty: p.faculty, description: p.ai_description })),
    faqs: (faqs.data ?? []).map((f) => ({ category: asFaqCategory(f.category), question: f.question, answer: f.answer })),
    notes: notes.data ?? [],
  };
}

export type AiRunResult =
  | {
      ok: true;
      output: AiOutput;
      decision: AiDecision;
      model: string;
      promptTokens: number;
      completionTokens: number;
      cost: number | null;
      latencyMs: number;
      runId: string;
    }
  | {
      ok: false;
      error: string;
      /** Selalu Pengalihan ke Staf dengan alasan Error AI. */
      decision: AiDecision;
      latencyMs: number;
      /** null bila AI tidak dipanggil (model/key belum diatur). */
      runId: string | null;
    };

/**
 * Satu giliran AI: susun konteks → OpenRouter → validasi output → mesin keputusan → catat `ai_runs`.
 * Tidak mengirim WhatsApp; yang mengirim (Fase 12) memakai `decision`.
 */
export async function runAi(deps: {
  db: SystemDb;
  openrouter: OpenRouterClient | null;
  settings: AiSettingsForRun;
  kb: KnowledgeBase;
  contact: AiContact;
  campaign: AiCampaign | null;
  history: AiHistoryItem[];
  latest: string[];
  conversationId?: string | null;
  isPlayground?: boolean;
  createdBy?: string | null;
  now?: () => number;
}): Promise<AiRunResult> {
  const now = deps.now ?? (() => performance.now());
  const errorDecision: AiDecision = { kind: "handover", reason: HANDOVER_REASON.aiError, notice: HANDOVER_NOTICE };
  if (!deps.openrouter) return { ok: false, error: "API key OpenRouter belum dipasang.", decision: errorDecision, latencyMs: 0, runId: null };
  if (!deps.settings.model) return { ok: false, error: "Model AI belum dipilih di Pengaturan AI.", decision: errorDecision, latencyMs: 0, runId: null };

  const messages = buildAiMessages({ style: deps.settings.styleInstructions, kb: deps.kb, contact: deps.contact, campaign: deps.campaign, history: deps.history, latest: deps.latest });
  const started = now();
  const completion = await deps.openrouter.complete({ model: deps.settings.model, messages, timeoutMs: AI_TIMEOUT_MS });
  const latencyMs = Math.max(0, Math.round(now() - started));

  const record = async (row: {
    model: string;
    prompt_tokens?: number;
    completion_tokens?: number;
    cost?: number | null;
    intent?: string | null;
    confidence?: number | null;
    outcome: "replied" | "handover" | "opt_out" | "error";
    handover_reason?: string | null;
    error?: string | null;
  }) => {
    const { data, error } = await deps.db
      .schema("sistem")
      .from("ai_runs")
      .insert({ ...row, latency_ms: latencyMs, conversation_id: deps.conversationId ?? null, is_playground: deps.isPlayground ?? false, created_by: deps.createdBy ?? null })
      .select("id")
      .single();
    if (error) throw new Error(`Catatan AI gagal disimpan: ${error.message}`);
    return data.id as string;
  };

  if (!completion.ok) {
    const runId = await record({ model: deps.settings.model, outcome: "error", error: completion.message.slice(0, 1000), handover_reason: HANDOVER_REASON.aiError });
    return { ok: false, error: completion.message, decision: errorDecision, latencyMs, runId };
  }

  const usage = { model: completion.model, prompt_tokens: completion.promptTokens, completion_tokens: completion.completionTokens, cost: completion.cost };
  const parsed = parseAiOutput(completion.content);
  if (!parsed.ok) {
    const runId = await record({ ...usage, outcome: "error", error: parsed.error, handover_reason: HANDOVER_REASON.aiError });
    return { ok: false, error: parsed.error, decision: errorDecision, latencyMs, runId };
  }

  const decision = decideAiAction(parsed.value, { confidenceThreshold: deps.settings.confidenceThreshold, registrationUrl: deps.settings.registrationUrl });
  const runId = await record({
    ...usage,
    intent: parsed.value.intent,
    confidence: parsed.value.confidence,
    outcome: decision.kind === "reply" ? "replied" : decision.kind === "opt_out" ? "opt_out" : "handover",
    handover_reason: decision.kind === "handover" ? decision.reason.slice(0, 200) : null,
  });
  return {
    ok: true,
    output: parsed.value,
    decision,
    model: completion.model,
    promptTokens: completion.promptTokens,
    completionTokens: completion.completionTokens,
    cost: completion.cost,
    latencyMs,
    runId,
  };
}
