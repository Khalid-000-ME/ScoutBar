import { it, describe } from "node:test";
import assert from "node:assert/strict";
import { verifyWebhookSecret } from "../src/initdata.js";

/**
 * The initData suite that used to live here went with the Mini App. Stake-token
 * identity is covered in staketoken.test.ts.
 */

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
