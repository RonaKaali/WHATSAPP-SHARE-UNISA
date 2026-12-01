import { describe, expect, it } from "vitest";
import { parseAiSettingsForm } from "./ai-settings";

const form = {
  auto_reply_enabled: false,
  model: " openai/gpt-4o-mini ",
  confidence_threshold: "0.6",
  style_instructions: " Sapa dengan Kak. ",
  registration_url: "https://pmb.unisa-bandung.ac.id/daftar",
  stop_keywords: "stop, Berhenti,\nstop",
  stop_confirmation_text: "Baik.",
  debounce_seconds: "8",
  attribution_days: "7",
  send_rate_per_minute: "60",
  daily_recipient_warning: "250",
};

describe("parseAiSettingsForm", () => {
  it("merapikan isian", () => {
    const r = parseAiSettingsForm(form);
    expect(r.ok && r.value).toMatchObject({
      model: "openai/gpt-4o-mini",
      confidence_threshold: 0.6,
      style_instructions: "Sapa dengan Kak.",
      stop_keywords: ["STOP", "BERHENTI"],
      debounce_seconds: 8,
    });
  });

  it("Link Pendaftaran: kosong boleh (jadi null), selain https:// ditolak", () => {
    const empty = parseAiSettingsForm({ ...form, registration_url: "" });
    expect(empty.ok && empty.value.registration_url).toBeNull();
    for (const bad of ["http://pmb.unisa-bandung.ac.id", "pmb.unisa-bandung.ac.id", "https://localhost", "javascript:alert(1)"]) {
      const r = parseAiSettingsForm({ ...form, registration_url: bad });
      expect(r.ok, bad).toBe(false);
      expect(!r.ok && r.field).toBe("registration_url");
    }
  });

  it("batas angka, model, dan Kata Kunci Berhenti", () => {
    expect(parseAiSettingsForm({ ...form, confidence_threshold: "1.5" }).ok).toBe(false);
    expect(parseAiSettingsForm({ ...form, debounce_seconds: "200" }).ok).toBe(false);
    expect(parseAiSettingsForm({ ...form, send_rate_per_minute: "2,5" }).ok).toBe(false);
    expect(parseAiSettingsForm({ ...form, model: "gpt 4" }).ok).toBe(false);
    expect(parseAiSettingsForm({ ...form, model: "" }).ok).toBe(true);
    expect(parseAiSettingsForm({ ...form, stop_keywords: " , " }).ok).toBe(false);
  });
});
