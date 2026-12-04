import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import { bodyMatchesCommitment, openBody, reasonHash, sealBody } from "../src/crypto.js";

const KEY = randomBytes(32).toString("base64");

describe("sealBody / openBody", () => {
  it("round-trips a message", () => {
    const sealed = sealBody("is HTS association required for the spender too?", KEY);
    assert.equal(openBody(sealed.ciphertext, KEY), "is HTS association required for the spender too?");
  });

  it("produces a 32-byte commitment", () => {
    const sealed = sealBody("hello", KEY);
    assert.match(sealed.bodyHash, /^0x[0-9a-f]{64}$/);
  });

  it("gives different ciphertext for the same plaintext", () => {
    // A fresh IV each time, so an observer cannot tell that two senders wrote
    // the same thing by comparing commitments.
    const a = sealBody("gm", KEY);
    const b = sealBody("gm", KEY);
    assert.notEqual(a.ciphertext, b.ciphertext);
    assert.notEqual(a.bodyHash, b.bodyHash);
  });

  it("matches its own commitment", () => {
    const sealed = sealBody("a specific question about topic ids", KEY);
    assert.equal(bodyMatchesCommitment(sealed.ciphertext, sealed.bodyHash), true);
  });

  it("detects a body swapped after the commitment went on-chain", () => {
    // This is the property the on-chain hash buys: nobody, including the
    // operator, can judge one message and claim it was another.
    const original = sealBody("original message", KEY);
    const swapped = sealBody("something else entirely", KEY);
    assert.equal(bodyMatchesCommitment(swapped.ciphertext, original.bodyHash), false);
  });

  it("refuses to decrypt a tampered ciphertext rather than returning garbage", () => {
    const sealed = sealBody("original message", KEY);
    const raw = Buffer.from(sealed.ciphertext, "base64");
    raw[raw.length - 1] = (raw[raw.length - 1] ?? 0) ^ 0xff;
    assert.throws(() => openBody(raw.toString("base64"), KEY));
  });

  it("refuses to decrypt with the wrong key", () => {
    const sealed = sealBody("original message", KEY);
    assert.throws(() => openBody(sealed.ciphertext, randomBytes(32).toString("base64")));
  });

  it("rejects a key that is not 32 bytes, with a runnable fix", () => {
    assert.throws(() => sealBody("x", Buffer.from("short").toString("base64")), /openssl rand/);
  });

  it("handles an empty body, which is what a pre-stake placeholder is", () => {
    const sealed = sealBody("", KEY);
    assert.equal(openBody(sealed.ciphertext, KEY), "");
  });

  it("handles unicode and newlines without corrupting them", () => {
    const text = "line one\nline two—with an em dash and ₹500";
    const sealed = sealBody(text, KEY);
    assert.equal(openBody(sealed.ciphertext, KEY), text);
  });
});

describe("reasonHash", () => {
  it("is stable for the same reason", () => {
    const a = reasonHash({ reasonCode: "MASS_TEMPLATED", reasonText: "Generic." });
    const b = reasonHash({ reasonCode: "MASS_TEMPLATED", reasonText: "Generic." });
    assert.equal(a, b);
  });

  it("changes when the explanation changes", () => {
    // The hash is written into the escrow, so the published reason can be shown
    // to be the one the money actually moved on.
    const a = reasonHash({ reasonCode: "MASS_TEMPLATED", reasonText: "Generic." });
    const b = reasonHash({ reasonCode: "MASS_TEMPLATED", reasonText: "Rewritten later." });
    assert.notEqual(a, b);
  });

  it("changes when the code changes", () => {
    const a = reasonHash({ reasonCode: "OFF_TOPIC", reasonText: "Same text." });
    const b = reasonHash({ reasonCode: "PROMOTIONAL", reasonText: "Same text." });
    assert.notEqual(a, b);
  });
});
