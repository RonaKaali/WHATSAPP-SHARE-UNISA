"use server";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth/current-user";
import { openRouterFromEnv } from "@/server/adapters/openrouter-http";
import { loadAiSettings, loadKnowledgeBase, runAi } from "@/server/ai/run";
import { CONTACT_TYPES, formatPhone } from "@/domain/contacts";
import { parseVariableMapping, resolveParams } from "@/domain/campaigns";
import { fillTemplate } from "@/domain/templates";
import type { AiCampaign, AiDecision, AiIntent } from "@/domain/ai";

const inputSchema = z.object({
  contact: z.object({
    name: z.string().trim().max(80),
    type: z.enum(CONTACT_TYPES),
    studyProgramId: z.uuid().nullable(),
    cohortYear: z.number().int().min(2000).max(2100).nullable(),
  }),
  campaignId: z.uuid().nullable(),
  history: z.array(z.object({ from: z.enum(["contact", "unisa"]), text: z.string().max(4000) })).max(40),
  message: z.string().trim().min(1, "Tulis pesan sebagai Kontak dulu.").max(2000, "Pesan paling panjang 2.000 karakter."),
});
export type PlaygroundInput = z.input<typeof inputSchema>;

export type PlaygroundResult =
  | {
      ok: true;
      decision: AiDecision;
      intent: AiIntent;
      confidence: number;
      aiReply: string;
      model: string;
      promptTokens: number;
      completionTokens: number;
      cost: number | null;
      latencyMs: number;
    }
  | { ok: false; error: string; decision: AiDecision | null; latencyMs: number };

/**
 * Uji coba AI: pipeline yang sama dengan Balasan AI Otomatis (konteks, OpenRouter, validasi, keputusan),
 * tanpa mengirim WhatsApp. Dicatat di ai_runs dengan is_playground = true.
 */
export async function runPlayground(input: PlaygroundInput): Promise<PlaygroundResult> {
  const user = await requireAdmin();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Isian tidak valid.", decision: null, latencyMs: 0 };
  const { contact, campaignId, history, message } = parsed.data;
  const db = createAdminClient();

  let studyProgram: string | null = null;
  if (contact.studyProgramId) {
    const { data } = await db.schema("kontak").from("study_programs").select("name, level").eq("id", contact.studyProgramId).maybeSingle();
    studyProgram = data ? `${data.level} ${data.name}` : null;
  }

  let campaign: AiCampaign | null = null;
  if (campaignId) {
    const { data: c } = await db.schema("kampanye").from("campaigns").select("name, kind, ai_brief, template_id, variable_mapping").eq("id", campaignId).maybeSingle();
    if (c) {
      const { data: t } = c.template_id ? await db.schema("pesan").from("templates").select("body_text, variable_count").eq("id", c.template_id).maybeSingle() : { data: null };
      const params = t ? resolveParams(parseVariableMapping(c.variable_mapping, t.variable_count), { name: contact.name, studyProgram, cohortYear: contact.cohortYear }) : [];
      campaign = { name: c.name, kind: c.kind === "informasi" ? "informasi" : "promosi", brief: c.ai_brief, templateText: t ? fillTemplate(t.body_text, params) : null };
    }
  }

  const [settings, kb] = await Promise.all([loadAiSettings(db), loadKnowledgeBase(db)]);
  const r = await runAi({
    db,
    openrouter: openRouterFromEnv(),
    settings,
    kb,
    contact: { name: contact.name, type: contact.type, studyProgram, cohortYear: contact.cohortYear },
    campaign,
    history: campaign?.templateText ? [{ from: "unisa", text: campaign.templateText }, ...history] : history,
    latest: [message],
    isPlayground: true,
    createdBy: user.id,
  });
  if (!r.ok) return { ok: false, error: r.error, decision: r.runId ? r.decision : null, latencyMs: r.latencyMs };
  return {
    ok: true,
    decision: r.decision,
    intent: r.output.intent,
    confidence: r.output.confidence,
    aiReply: r.output.reply,
    model: r.model,
    promptTokens: r.promptTokens,
    completionTokens: r.completionTokens,
    cost: r.cost,
    latencyMs: r.latencyMs,
  };
}

export type PlaygroundContact = { id: string; label: string; name: string; type: (typeof CONTACT_TYPES)[number]; studyProgramId: string | null; cohortYear: number | null };

/** Cari Kontak sungguhan untuk dipakai datanya (nama, jenis, Program Studi, Angkatan). */
export async function findPlaygroundContacts(query: string): Promise<PlaygroundContact[]> {
  await requireAdmin();
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const supabase = await createClient();
  const { data } = await supabase.schema("kontak").rpc("search_contacts", { p_query: q, p_limit: 8, p_offset: 0 });
  return (data ?? []).map((c) => ({
    id: c.id,
    label: `${c.name || "Tanpa nama"} · ${formatPhone(c.phone_e164)}`,
    name: c.name,
    type: (CONTACT_TYPES as readonly string[]).includes(c.contact_type) ? (c.contact_type as PlaygroundContact["type"]) : "unknown",
    studyProgramId: c.study_program_id,
    cohortYear: c.cohort_year,
  }));
}
