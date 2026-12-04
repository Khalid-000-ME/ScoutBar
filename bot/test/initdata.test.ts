import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { InitDataError, verifyInitData, verifyWebhookSecret } from "../src/initdata.js";

const BOT_TOKEN = "123456:TEST-TOKEN-NOT-REAL";

/** Build a correctly signed payload, the way Telegram would. */
function signInitData(fields: Record<string, string>): string {
  const pairs = Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .sort();
  const secret = createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const hash = createHmac("sha256", secret).update(pairs.join("\n")).digest("hex");

  const params = new URLSearchParams(fields);
  params.set("hash", hash);
  return params.toString();
}

const nowSeconds = (): number => Math.floor(Date.now() / 1000);

const validFields = (overrides: Record<string, string> = {}): Record<string, string> => ({
  auth_date: String(nowSeconds()),
  user: JSON.stringify({ id: 4242, first_name: "Ada", username: "ada" }),
  start_param: "-1001234567890",
  ...overrides,
});

describe("verifyInitData", () => {
  it("accepts a correctly signed payload", () => {
    const verified = verifyInitData(signInitData(validFields()), BOT_TOKEN);
    assert.equal(verified.user.id, 4242);
    assert.equal(verified.user.username, "ada");
    assert.equal(verified.startParam, "-1001234567890");
  });

  it("rejects a tampered hash", () => {
    const signed = signInitData(validFields());
    const tampered = signed.replace(/hash=[0-9a-f]+/, `hash=${"0".repeat(64)}`);
    assert.throws(() => verifyInitData(tampered, BOT_TOKEN), InitDataError);
  });

  it("rejects a payload whose user was swapped after signing", () => {
    // The attack this check exists for: keep a real signature, change who you
    // claim to be. If this passed, anybody could stake as anybody.
    const signed = signInitData(validFields());
    const params = new URLSearchParams(signed);
    params.set("user", JSON.stringify({ id: 9999, first_name: "Mallory" }));
    assert.throws(() => verifyInitData(params.toString(), BOT_TOKEN), InitDataError);
  });

  it("rejects a signature made with a different bot token", () => {
    assert.throws(() => verifyInitData(signInitData(validFields()), "999:OTHER-TOKEN"), InitDataError);
  });

  it("rejects a payload past its age window", () => {
    const old = signInitData(validFields({ auth_date: String(nowSeconds() - 7200) }));
    assert.throws(() => verifyInitData(old, BOT_TOKEN, { maxAgeSeconds: 3600 }), /past the/);
  });

  it("accepts a payload inside its age window", () => {
    const recent = signInitData(validFields({ auth_date: String(nowSeconds() - 60) }));
    assert.doesNotThrow(() => verifyInitData(recent, BOT_TOKEN, { maxAgeSeconds: 3600 }));
  });

  it("rejects a payload dated in the future", () => {
    const future = signInitData(validFields({ auth_date: String(nowSeconds() + 600) }));
    assert.throws(() => verifyInitData(future, BOT_TOKEN), /future/);
  });

  it("rejects a payload with no hash at all", () => {
    const params = new URLSearchParams(validFields());
    assert.throws(() => verifyInitData(params.toString(), BOT_TOKEN), /no hash/);
  });

  it("rejects an empty payload", () => {
    assert.throws(() => verifyInitData("", BOT_TOKEN), /Missing initData/);
  });

  it("rejects verification with no configured bot token", () => {
    assert.throws(() => verifyInitData(signInitData(validFields()), ""), /No bot token/);
  });

  it("rejects a user field that is not JSON", () => {
    const signed = signInitData(validFields({ user: "not-json" }));
    assert.throws(() => verifyInitData(signed, BOT_TOKEN), /valid JSON/);
  });

  it("rejects a user with no numeric id", () => {
    const signed = signInitData(validFields({ user: JSON.stringify({ first_name: "Nobody" }) }));
    assert.throws(() => verifyInitData(signed, BOT_TOKEN), /numeric id/);
  });
});

describe("verifyWebhookSecret", () => {
  it("accepts the matching secret", () => {
    assert.equal(verifyWebhookSecret("s3cret", "s3cret"), true);
  });

  it("rejects a wrong secret", () => {
    assert.equal(verifyWebhookSecret("wrong", "s3cret"), false);
  });

  it("rejects a missing header, so an unsigned post cannot forge a join", () => {
    assert.equal(verifyWebhookSecret(undefined, "s3cret"), false);
  });

  it("rejects when no secret is configured, rather than letting everything through", () => {
    assert.equal(verifyWebhookSecret("anything", ""), false);
  });
});
