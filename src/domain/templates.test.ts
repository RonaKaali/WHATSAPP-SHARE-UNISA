import { describe, expect, it } from "vitest";
import assert from "node:assert/strict";
import { countTemplateVariables, diffTemplates, templateBodyText, templateDraftComponents, templateDraftProblems, type StoredTemplate } from "./templates";
import type { RemoteTemplate } from "@/server/adapters/kirimdev";

describe("countTemplateVariables", () => {
  it("tanpa variabel", () => {
    assert.equal(countTemplateVariables("Terima kasih sudah mendaftar di UNISA."), 0);
    assert.equal(countTemplateVariables(null), 0);
  });
  it("variabel berurutan", () => {
    assert.equal(countTemplateVariables("Halo {{1}}, pendaftaran {{2}} dibuka."), 2);
  });
  it("variabel berulang dihitung sekali", () => {
    assert.equal(countTemplateVariables("{{1}}, ingat ya {{1}}!"), 1);
  });
  it("tidak berurutan: jumlah parameter = nomor tertinggi", () => {
    assert.equal(countTemplateVariables("{{2}} lalu {{1}}"), 2);
    assert.equal(countTemplateVariables("{{1}} dan {{3}}"), 3);
  });
  it("spasi di dalam kurung kurawal diterima; teks bukan angka diabaikan", () => {
    assert.equal(countTemplateVariables("Halo {{ 1 }} {{nama}}"), 1);
  });
});

describe("templateBodyText", () => {
  it("komponen BODY gaya Meta (huruf besar/kecil)", () => {
    assert.equal(templateBodyText([{ type: "HEADER", text: "PMB" }, { type: "BODY", text: "Halo {{1}}" }], null), "Halo {{1}}");
    assert.equal(templateBodyText([{ type: "body", text: "x" }], null), "x");
  });
  it("tanpa komponen BODY: pakai content bila ada", () => {
    assert.equal(templateBodyText(null, "Isi"), "Isi");
    assert.equal(templateBodyText({}, null), null);
  });
});

const remote = (name: string, status = "approved", body = "Halo {{1}}", category = "MARKETING"): RemoteTemplate => ({
  name,
  language: "id",
  category,
  status,
  components: [{ type: "BODY", text: body }],
});

const stored = (name: string, available = true, body = "Halo {{1}}", status = "approved"): StoredTemplate => ({
  name,
  language: "id",
  category: "MARKETING",
  status,
  bodyText: body,
  available,
});

describe("diffTemplates", () => {
  it("menghitung baru, berubah, dan tidak tersedia", () => {
    const result = diffTemplates(
      [stored("tetap"), stored("diubah"), stored("hilang"), stored("ditolak"), stored("sudah_tidak_tersedia", false)],
      [remote("tetap"), remote("diubah", "approved", "Halo {{1}}, {{2}}"), remote("ditolak", "rejected"), remote("baru")],
    );
    assert.deepEqual(result.counts, { added: 1, changed: 1, unavailable: 2 });
    const byName = new Map(result.rows.map((r) => [r.name, r]));
    assert.equal(byName.get("baru")!.available, true);
    assert.equal(byName.get("diubah")!.variableCount, 2);
    assert.equal(byName.get("ditolak")!.available, false);
    assert.equal(byName.has("hilang"), false, "yang hilang tidak dikirim ulang; ditandai tidak tersedia oleh database");
  });

  it("Template berstatus pending tidak tersedia; Template baru yang belum disetujui tidak dihitung tidak tersedia", () => {
    const result = diffTemplates([], [remote("menunggu", "pending")]);
    assert.deepEqual(result.counts, { added: 1, changed: 0, unavailable: 0 });
    assert.equal(result.rows[0]!.available, false);
  });

  it("nama sama dengan bahasa berbeda adalah Template berbeda", () => {
    const result = diffTemplates([stored("info")], [remote("info"), { ...remote("info"), language: "en" }]);
    assert.deepEqual(result.counts, { added: 1, changed: 0, unavailable: 0 });
  });
});

describe("fillTemplate & templateParamsError", () => {
  it("mengisi variabel sesuai nomornya; yang tidak diisi dibiarkan", async () => {
    const { fillTemplate } = await import("./templates");
    assert.equal(fillTemplate("Halo {{1}}, prodi {{2}}. Salam {{1}}!", ["Siti", "S1 Kebidanan"]), "Halo Siti, prodi S1 Kebidanan. Salam Siti!");
    assert.equal(fillTemplate("Halo {{1}} {{3}}", ["A"]), "Halo A {{3}}");
  });
  it("jumlah isian harus sesuai; kosong, baris baru, dan spasi berlebih ditolak", async () => {
    const { templateParamsError } = await import("./templates");
    assert.equal(templateParamsError(2, ["Siti", "S1"]), null);
    assert.match(templateParamsError(2, ["Siti"])!, /butuh 2 isian/);
    assert.match(templateParamsError(1, ["  "])!, /\{\{1\}\} masih kosong/);
    assert.match(templateParamsError(1, ["a\nb"])!, /baris baru/);
  });
});

describe("draf Template", () => {
  const draft = { name: "pmb_info", language: "id", category: "MARKETING" as const, bodyText: "Halo Kak {{1}}, pendaftaran {{2}} dibuka.", footerText: "Balas STOP bila tidak ingin menerima promosi lagi.", bodyExamples: ["Ayu", "Gelombang 1"] };
  it("draf valid → komponen BODY dengan contoh + FOOTER", () => {
    expect(templateDraftProblems(draft)).toEqual([]);
    expect(templateDraftComponents(draft)).toEqual([
      { type: "BODY", text: draft.bodyText, example: { body_text: [["Ayu", "Gelombang 1"]] } },
      { type: "FOOTER", text: draft.footerText },
    ]);
    expect(templateDraftComponents({ ...draft, bodyText: "Tanpa variabel.", bodyExamples: [], footerText: null })).toEqual([{ type: "BODY", text: "Tanpa variabel." }]);
  });
  it("melanggar aturan Meta → masalah tercantum", () => {
    expect(templateDraftProblems({ ...draft, name: "PMB Info" })).toHaveLength(1);
    expect(templateDraftProblems({ ...draft, bodyText: "{{1}}, pendaftaran {{2}} dibuka." })).toContain("Isi tidak boleh diawali atau diakhiri variabel.");
    expect(templateDraftProblems({ ...draft, bodyText: "Halo {{1}} {{2}} ya." })).toContain("Dua variabel tidak boleh berdampingan.");
    expect(templateDraftProblems({ ...draft, bodyText: "Halo {{1}}, info {{3}} ya." })).toContain("Variabel harus berurutan mulai {{1}}.");
    expect(templateDraftProblems({ ...draft, bodyExamples: ["Ayu"] })).toContain("Isi contoh untuk 2 variabel.");
    expect(templateDraftProblems({ ...draft, footerText: "x".repeat(61) })).toHaveLength(1);
  });
});
