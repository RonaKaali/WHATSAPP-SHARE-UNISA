import { afterAll, beforeAll, describe, it } from "vitest";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, createTestUser, deleteTestUsers, hasTestDb, signedInClient, type TestUser } from "@/test/db";
import { FakeOpenRouter } from "@/test/fakes";
import type { SystemDb } from "@/server/system-db";
import { HANDOVER_REASON } from "@/domain/ai";
import { loadKnowledgeBase, runAi, type AiSettingsForRun } from "./run";

/**
 * Fase 11: Knowledge Base (hanya item aktif masuk konteks), hak akses, dan pipeline AI lewat pintu masuk
 * runAi dengan OpenRouter palsu. Database dipakai bersama: data uji diberi penanda unik dan dihapus.
 */
const run = crypto.randomUUID().slice(0, 6);
const db = () => adminClient() as unknown as SystemDb;
const settings: AiSettingsForRun = { model: "uji/model", styleInstructions: "Sapa dengan Kak.", confidenceThreshold: 0.6, registrationUrl: "https://pmb.example.ac.id/daftar" };
const contact = { name: "Ayu", type: "calon_mahasiswa" as const, studyProgram: null, cohortYear: null };
const reply = (o: Record<string, unknown>) => JSON.stringify({ reply: "Biaya pendaftaran Rp300.000, Kak.", intent: "question", confidence: 0.9, needs_handover: false, handover_reason: null, ...o });

describe.skipIf(!hasTestDb)("Knowledge Base & pipeline AI", () => {
  let admin: TestUser, cs: TestUser;
  let adminDb: SupabaseClient, csDb: SupabaseClient;
  const faqIds: string[] = [];
  const noteIds: string[] = [];
  const runIds: string[] = [];

  beforeAll(async () => {
    admin = await createTestUser({ label: "admin-f11", role: "admin" });
    cs = await createTestUser({ label: "cs-f11" });
    [adminDb, csDb] = await Promise.all([signedInClient(admin), signedInClient(cs)]);
  });

  afterAll(async () => {
    const a = adminClient();
    if (faqIds.length) await a.schema("sistem").from("faqs").delete().in("id", faqIds);
    if (noteIds.length) await a.schema("sistem").from("knowledge_notes").delete().in("id", noteIds);
    if (runIds.length) await a.schema("sistem").from("ai_runs").delete().in("id", runIds);
    await deleteTestUsers();
  });

  it("Admin mengelola FAQ & catatan; Staf CS tidak bisa membaca atau menulis", async () => {
    const faq = await adminDb.schema("sistem").from("faqs").insert({ category: "biaya", question: `Biaya daftar ${run}?`, answer: "Rp300.000." }).select("id").single();
    assert.equal(faq.error, null, faq.error?.message);
    faqIds.push(faq.data!.id);
    const off = await adminDb.schema("sistem").from("faqs").insert({ category: "pmb", question: `Gelombang 1 ${run}?`, answer: "Sudah tutup.", is_active: false }).select("id").single();
    faqIds.push(off.data!.id);
    const note = await adminDb.schema("sistem").from("knowledge_notes").insert({ title: `Jadwal ${run}`, body: "Tes tulis 5 Desember." }).select("id").single();
    noteIds.push(note.data!.id);
    const offNote = await adminDb.schema("sistem").from("knowledge_notes").insert({ title: `Lama ${run}`, body: "Tidak berlaku.", is_active: false }).select("id").single();
    noteIds.push(offNote.data!.id);

    assert.deepEqual((await csDb.schema("sistem").from("faqs").select("id").in("id", faqIds)).data, []);
    const csInsert = await csDb.schema("sistem").from("faqs").insert({ category: "umum", question: "x", answer: "y" });
    assert.ok(csInsert.error, "Staf CS tidak boleh menambah FAQ");
    const bad = await adminDb.schema("sistem").from("faqs").insert({ category: "jualan", question: "x", answer: "y" });
    assert.ok(bad.error, "kategori harus salah satu yang tersedia");
  });

  it("hanya item aktif masuk Knowledge Base untuk AI", async () => {
    const kb = await loadKnowledgeBase(db());
    const questions = kb.faqs.map((f) => f.question);
    assert.ok(questions.includes(`Biaya daftar ${run}?`));
    assert.ok(!questions.includes(`Gelombang 1 ${run}?`));
    const titles = kb.notes.map((n) => n.title);
    assert.ok(titles.includes(`Jadwal ${run}`));
    assert.ok(!titles.includes(`Lama ${run}`));
    assert.ok(kb.programs.length > 0, "Program Studi aktif ikut");
  });

  it("Link Pendaftaran wajib https://", async () => {
    const res = await adminDb.schema("sistem").from("ai_settings").update({ registration_url: "http://pmb.example.ac.id" }).eq("id", true).select("id");
    assert.ok(res.error, "http:// ditolak");
  });

  it("uji coba: balasan dicatat di ai_runs (token, biaya, intent, is_playground) tanpa mengirim apa pun", async () => {
    const openrouter = new FakeOpenRouter().willReturn({ ok: true, content: reply({}), model: "uji/model", promptTokens: 900, completionTokens: 40, cost: 0.00021 });
    let t = 0;
    const r = await runAi({ db: db(), openrouter, settings, kb: await loadKnowledgeBase(db()), contact, campaign: null, history: [], latest: ["Biayanya berapa?"], isPlayground: true, createdBy: admin.id, now: () => (t += 1500) });
    assert.equal(r.ok, true);
    assert.deepEqual(r.ok && r.decision, { kind: "reply", text: "Biaya pendaftaran Rp300.000, Kak." });
    runIds.push(r.runId!);
    const sys = openrouter.requests[0]!.messages[0]!.content;
    assert.ok(sys.includes(`Biaya daftar ${run}?`) && !sys.includes(`Gelombang 1 ${run}?`), "konteks memakai Knowledge Base aktif saja");
    assert.equal(openrouter.requests[0]!.model, "uji/model");

    const { data: row } = await adminDb.schema("sistem").from("ai_runs").select("*").eq("id", r.runId!).single();
    assert.equal(row!.is_playground, true);
    assert.equal(row!.outcome, "replied");
    assert.equal(row!.intent, "question");
    assert.equal(Number(row!.confidence), 0.9);
    assert.deepEqual([row!.prompt_tokens, row!.completion_tokens, Number(row!.cost), row!.latency_ms], [900, 40, 0.00021, 1500]);
    assert.equal(row!.created_by, admin.id);
    assert.deepEqual((await csDb.schema("sistem").from("ai_runs").select("id").eq("id", r.runId!)).data, [], "Staf CS tidak melihat catatan AI");
  });

  it("output tidak valid atau OpenRouter gagal → error tercatat, keputusan Pengalihan ke Staf", async () => {
    const openrouter = new FakeOpenRouter().willReturn(
      { ok: true, content: "Halo kak, biayanya murah kok!", model: "uji/model", promptTokens: 10, completionTokens: 5, cost: 0.00001 },
      { ok: false, status: 402, message: "Saldo kredit OpenRouter habis.", retryable: false },
    );
    for (const expected of ["Output AI bukan JSON.", "Saldo kredit OpenRouter habis."]) {
      const r = await runAi({ db: db(), openrouter, settings, kb: { programs: [], faqs: [], notes: [] }, contact, campaign: null, history: [], latest: ["?"], isPlayground: true });
      assert.equal(r.ok, false);
      assert.equal(!r.ok && r.error, expected);
      assert.deepEqual(r.decision, { kind: "handover", reason: HANDOVER_REASON.aiError, notice: r.decision.kind === "handover" ? r.decision.notice : "" });
      runIds.push(r.runId!);
      const { data: row } = await adminClient().schema("sistem").from("ai_runs").select("outcome, error").eq("id", r.runId!).single();
      assert.deepEqual(row, { outcome: "error", error: expected });
    }
  });

  it("Minat Mendaftar & minta staf tercatat dengan keputusannya; tanpa key/model AI tidak dipanggil", async () => {
    const openrouter = new FakeOpenRouter().willReturn(
      { ok: true, content: reply({ intent: "registration_interest", reply: "Silakan daftar, Kak." }), model: "uji/model", promptTokens: 1, completionTokens: 1, cost: null },
      { ok: true, content: reply({ intent: "human_request", reply: "" }), model: "uji/model", promptTokens: 1, completionTokens: 1, cost: null },
    );
    const base = { db: db(), openrouter, settings, kb: { programs: [], faqs: [], notes: [] }, contact, campaign: null, history: [], isPlayground: true };
    const daftar = await runAi({ ...base, latest: ["Mau daftar"] });
    assert.ok(daftar.ok && daftar.decision.kind === "reply" && daftar.decision.text.endsWith("https://pmb.example.ac.id/daftar"));
    const staf = await runAi({ ...base, latest: ["Mau bicara sama orang"] });
    assert.ok(staf.ok && staf.decision.kind === "handover");
    runIds.push(daftar.runId!, staf.runId!);
    const { data: rows } = await adminClient().schema("sistem").from("ai_runs").select("outcome, handover_reason, cost").in("id", [daftar.runId!, staf.runId!]);
    assert.deepEqual(new Set(rows!.map((x) => x.outcome)), new Set(["replied", "handover"]));
    assert.ok(rows!.some((x) => x.handover_reason === HANDOVER_REASON.humanRequest));

    const noKey = await runAi({ ...base, openrouter: null, latest: ["halo"] });
    assert.deepEqual([noKey.ok, !noKey.ok && noKey.error, noKey.runId], [false, "API key OpenRouter belum dipasang.", null]);
    const noModel = await runAi({ ...base, settings: { ...settings, model: "" }, latest: ["halo"] });
    assert.equal(!noModel.ok && noModel.error, "Model AI belum dipilih di Pengaturan AI.");
  });
});
