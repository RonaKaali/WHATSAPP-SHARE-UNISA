import "server-only";
import { createClient } from "@/lib/supabase/server";
import { AI_STUCK_MINUTES } from "@/domain/inbox";
import { periodStart, wibMonthStart, type Period } from "@/domain/dashboard";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : 0);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

export type SendCounts = { sent: number; failed: number };
export type CampaignReply = { id: string; name: string; status: string; startedAt: string | null; sent: number; replied: number };

export type AdminOverview = {
  activeCampaigns: { running: number; paused: number; scheduled: number };
  campaignMessages: SendCounts;
  chatMessages: { staff: SendCounts; ai: SendCounts; system: SendCounts };
  campaigns: CampaignReply[];
  registrationInterest: number;
  waiting: number;
  aiMonth: { cost: number; costPlayground: number; runs: number; replied: number; handover: number };
};

const counts = (v: unknown): SendCounts => (isObj(v) ? { sent: n(v.sent), failed: n(v.failed) } : { sent: 0, failed: 0 });

/** Ubah hasil sistem.dashboard_admin ke bentuk yang dipakai halaman (diekspor untuk test). */
export function parseAdminOverview(raw: unknown): AdminOverview {
  const r = isObj(raw) ? raw : {};
  const ac = isObj(r.active_campaigns) ? r.active_campaigns : {};
  const chat = isObj(r.chat_messages) ? r.chat_messages : {};
  const ai = isObj(r.ai_month) ? r.ai_month : {};
  return {
    activeCampaigns: { running: n(ac.running), paused: n(ac.paused), scheduled: n(ac.scheduled) },
    campaignMessages: counts(r.campaign_messages),
    chatMessages: { staff: counts(chat.staff), ai: counts(chat.ai), system: counts(chat.system) },
    campaigns: (Array.isArray(r.campaigns) ? r.campaigns : []).filter(isObj).map((c) => {
      const s = isObj(c.stats) ? c.stats : {};
      return { id: String(c.id), name: String(c.name ?? ""), status: String(c.status ?? ""), startedAt: str(c.started_at), sent: n(s.sent), replied: n(s.replied) };
    }),
    registrationInterest: n(r.registration_interest),
    waiting: n(r.waiting),
    aiMonth: { cost: n(ai.cost), costPlayground: n(ai.cost_playground), runs: n(ai.runs), replied: n(ai.replied), handover: n(ai.handover) },
  };
}

/** Angka Dashboard Admin untuk periode (WIB). Biaya AI selalu untuk bulan berjalan (WIB). */
export async function getAdminOverview(period: Period, now: Date): Promise<AdminOverview> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").rpc("dashboard_admin", {
    p_from: periodStart(period, now).toISOString(),
    p_month_start: wibMonthStart(now).toISOString(),
    p_stuck_before: new Date(now.getTime() - AI_STUCK_MINUTES * 60_000).toISOString(),
  });
  if (error) throw new Error("Angka Dashboard gagal dimuat.");
  return parseAdminOverview(data);
}

/** Versi Staf CS: antrian Menunggu staf & Percakapan miliknya (aturan antrian sama dengan Inbox). */
export async function getStaffQueue(userId: string, now: Date): Promise<{ waiting: number; mine: number }> {
  const supabase = await createClient();
  const { data: settings } = await supabase.schema("sistem").from("ai_settings").select("auto_reply_enabled").maybeSingle();
  let waiting = supabase
    .schema("pesan").from("conversations")
    .select("id", { count: "exact", head: true })
    .eq("status", "open")
    .is("assigned_to", null)
    .not("unanswered_since", "is", null);
  if (settings?.auto_reply_enabled) {
    waiting = waiting.or(`mode.eq.human,unanswered_since.lt.${new Date(now.getTime() - AI_STUCK_MINUTES * 60_000).toISOString()}`);
  }
  const mine = supabase.schema("pesan").from("conversations").select("id", { count: "exact", head: true }).eq("status", "open").eq("assigned_to", userId);
  const [w, m] = await Promise.all([waiting, mine]);
  if (w.error || m.error) throw new Error("Antrian Inbox gagal dimuat.");
  return { waiting: w.count ?? 0, mine: m.count ?? 0 };
}

export type IntegrationHealth = {
  lastWebhookAt: string | null;
  eventsFailed24h: number;
  eventsIgnored24h: number;
  lastHeartbeatAt: string | null;
  jobsWaiting: number;
  jobsFailed24h: number;
  webhookAlertHours: number;
  whatsappAccounts: number;
};

export function parseIntegrationHealth(raw: unknown): IntegrationHealth {
  const r = isObj(raw) ? raw : {};
  return {
    lastWebhookAt: str(r.last_webhook_at),
    eventsFailed24h: n(r.events_failed_24h),
    eventsIgnored24h: n(r.events_ignored_24h),
    lastHeartbeatAt: str(r.last_heartbeat_at),
    jobsWaiting: n(r.jobs_waiting),
    jobsFailed24h: n(r.jobs_failed_24h),
    webhookAlertHours: n(r.webhook_alert_hours) || 24,
    whatsappAccounts: n(r.whatsapp_accounts),
  };
}

export async function getIntegrationHealth(): Promise<IntegrationHealth> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").rpc("integration_health");
  if (error) throw new Error("Status integrasi gagal dimuat.");
  return parseIntegrationHealth(data);
}

export const WEBHOOK_STATUSES = ["received", "processed", "ignored", "failed"] as const;
export type WebhookStatus = (typeof WEBHOOK_STATUSES)[number];
export const asWebhookStatus = (v: unknown): WebhookStatus | null => ((WEBHOOK_STATUSES as readonly unknown[]).includes(v) ? (v as WebhookStatus) : null);

export type WebhookEventRow = { id: number; eventType: string; status: string; error: string | null; receivedAt: string; processedAt: string | null };
export const WEBHOOK_PAGE_SIZE = 50;

export async function listWebhookEvents(status: WebhookStatus | null, before: number | null): Promise<WebhookEventRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("sistem").rpc("list_webhook_events", { p_status: status, p_before: before, p_limit: WEBHOOK_PAGE_SIZE });
  if (error) throw new Error("Log webhook gagal dimuat.");
  return (data ?? []).map((e) => ({ id: e.id, eventType: e.event_type, status: e.status, error: e.error, receivedAt: e.received_at, processedAt: e.processed_at }));
}
