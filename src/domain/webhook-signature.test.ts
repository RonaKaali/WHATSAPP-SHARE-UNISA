import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyKirimSignature } from "./webhook-signature";

const NOW = 1_795_850_000; // detik Unix
const BODY = '{"object":"whatsapp_business_account","entry":[]}';

function sign(secret: string, t: number, body: string): string {
  return createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
}

describe("verifikasi tanda tangan webhook Kirimdev", () => {
  it("menerima tanda tangan yang valid", () => {
    const header = `t=${NOW},v1=${sign("whsec_aktif", NOW, BODY)}`;
    assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: ["whsec_aktif"], nowSeconds: NOW }), true);
  });

  it("menolak tanda tangan dari secret lain", () => {
    const header = `t=${NOW},v1=${sign("whsec_palsu", NOW, BODY)}`;
    assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: ["whsec_aktif"], nowSeconds: NOW }), false);
  });

  it("menolak body yang diubah setelah ditandatangani", () => {
    const header = `t=${NOW},v1=${sign("whsec_aktif", NOW, BODY)}`;
    const tampered = BODY.replace("[]", '[{"id":"x"}]');
    assert.equal(verifyKirimSignature({ rawBody: tampered, header, secrets: ["whsec_aktif"], nowSeconds: NOW }), false);
  });

  it("menerima saat rotasi secret: header membawa beberapa v1 dan salah satunya cocok", () => {
    const header = `t=${NOW},v1=${sign("whsec_lama", NOW, BODY)},v1=${sign("whsec_baru", NOW, BODY)}`;
    assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: ["whsec_baru"], nowSeconds: NOW }), true);
  });

  it("menerima bila salah satu dari beberapa secret aktif cocok", () => {
    const header = `t=${NOW},v1=${sign("whsec_lama", NOW, BODY)}`;
    assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: ["whsec_baru", "whsec_lama"], nowSeconds: NOW }), true);
  });

  it("menolak timestamp yang lebih tua dari toleransi 300 detik", () => {
    const t = NOW - 301;
    const header = `t=${t},v1=${sign("whsec_aktif", t, BODY)}`;
    assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: ["whsec_aktif"], nowSeconds: NOW }), false);
  });

  it("menerima timestamp tepat di batas toleransi", () => {
    const t = NOW - 300;
    const header = `t=${t},v1=${sign("whsec_aktif", t, BODY)}`;
    assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: ["whsec_aktif"], nowSeconds: NOW }), true);
  });

  it("menolak timestamp yang terlalu jauh di masa depan", () => {
    const t = NOW + 301;
    const header = `t=${t},v1=${sign("whsec_aktif", t, BODY)}`;
    assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: ["whsec_aktif"], nowSeconds: NOW }), false);
  });

  it("menolak header yang hilang, rusak, atau tanpa v1", () => {
    const valid = sign("whsec_aktif", NOW, BODY);
    for (const header of [null, "", "garbage", `v1=${valid}`, `t=${NOW}`, `t=abc,v1=${valid}`, `t=${NOW},v1=zz${valid.slice(2)}`, `t=${NOW},v1=${valid.slice(0, 10)}`]) {
      assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: ["whsec_aktif"], nowSeconds: NOW }), false, String(header));
    }
  });

  it("menolak bila tidak ada secret yang dikonfigurasi", () => {
    const header = `t=${NOW},v1=${sign("whsec_aktif", NOW, BODY)}`;
    assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: [], nowSeconds: NOW }), false);
  });

  it("menerima spasi di sekitar bagian header", () => {
    const header = ` t=${NOW} , v1=${sign("whsec_aktif", NOW, BODY)} `;
    assert.equal(verifyKirimSignature({ rawBody: BODY, header, secrets: ["whsec_aktif"], nowSeconds: NOW }), true);
  });
});
