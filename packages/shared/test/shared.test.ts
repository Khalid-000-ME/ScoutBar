import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertVerdictConsistent,
  caip10,
  caip19Erc20,
  formatAmount,
  fromMinor,
  hcsUri,
  parseCaip10,
  parseCaip19Erc20,
  parseHcsUri,
  shouldBan,
  toMinor,
  truncate,
  txUrl,
  usdFromTokens,
  verdictFor,
  verdictSchema,
} from "../src/index.js";

describe("money", () => {
  it("round-trips minor units", () => {
    assert.equal(toMinor("0.50"), 500_000n);
    assert.equal(fromMinor(500_000n), "0.500000");
    assert.equal(formatAmount(500_000n), "0.50 USDC");
  });

  it("handles whole numbers and zero", () => {
    assert.equal(toMinor("2"), 2_000_000n);
    assert.equal(toMinor("0"), 0n);
    assert.equal(formatAmount(0n), "0.00 USDC");
  });

  it("refuses an amount that would silently lose value", () => {
    // Seven decimal places cannot be represented in a 6dp asset. Rounding here
    // would quietly change what somebody is charged.
    assert.throws(() => toMinor("0.1234567"), /decimal places/);
  });

  it("rejects malformed amounts rather than coercing them", () => {
    assert.throws(() => toMinor("abc"));
    assert.throws(() => toMinor("-1.00"));
    assert.throws(() => toMinor(""));
  });

  it("formats negatives, so a ledger in deficit reads correctly", () => {
    assert.equal(fromMinor(-1_500_000n), "-1.500000");
  });

  it("prices a judgment from real token counts", () => {
    // 1480 in / 190 out at Opus 5.5 rates, nothing cached.
    const cost = usdFromTokens(1480, 190, 0, { input: 4, output: 20, cachedInput: 0.2 });
    assert.equal(fromMinor(cost), "0.009720");
  });

  it("bills cached input at the cache rate, not the full rate", () => {
    // Same request with 1200 of the 1480 input tokens served from cache.
    const cost = usdFromTokens(1480, 190, 1200, { input: 4, output: 20, cachedInput: 0.2 });
    assert.equal(fromMinor(cost), "0.005160");
  });
});

describe("reason codes", () => {
  it("maps every code to the verdict it implies", () => {
    assert.equal(verdictFor("ON_TOPIC_GENUINE"), "refund");
    assert.equal(verdictFor("ON_TOPIC_UNCERTAIN"), "refund");
    assert.equal(verdictFor("MASS_TEMPLATED"), "forfeit");
    assert.equal(verdictFor("SLA_EXPIRED"), "refund");
  });

  it("accepts a consistent judgment", () => {
    assert.doesNotThrow(() => assertVerdictConsistent("forfeit", "PROMOTIONAL"));
    assert.doesNotThrow(() => assertVerdictConsistent("refund", "ON_TOPIC_UNCERTAIN"));
  });

  it("rejects a judgment whose verdict contradicts its reason", () => {
    // Settling on this would take somebody's money on the strength of a
    // contradiction, so it has to fail loudly rather than pick a side.
    assert.throws(() => assertVerdictConsistent("forfeit", "ON_TOPIC_GENUINE"), /Inconsistent/);
    assert.throws(() => assertVerdictConsistent("refund", "DECEPTIVE"), /Inconsistent/);
  });

  it("reserves removal from the group for deception only", () => {
    assert.equal(shouldBan("DECEPTIVE"), true);
    assert.equal(shouldBan("IMPERSONATION"), true);
    assert.equal(shouldBan("OFF_TOPIC"), false);
    assert.equal(shouldBan("PROMOTIONAL"), false);
    assert.equal(shouldBan("MASS_TEMPLATED"), false);
  });
});

describe("verdict schema", () => {
  const valid = {
    verdict: "forfeit",
    reason_code: "MASS_TEMPLATED",
    reason_text: "This message would read the same to any other group.",
    confidence: 0.86,
  };

  it("accepts a well-formed verdict", () => {
    assert.equal(verdictSchema.parse(valid).confidence, 0.86);
  });

  it("rejects a system-only reason code coming from the model", () => {
    // SLA_EXPIRED is set by expire(), never claimed by a judge.
    assert.equal(verdictSchema.safeParse({ ...valid, reason_code: "SLA_EXPIRED" }).success, false);
  });

  it("rejects an over-long reason, which would be truncated in the chat", () => {
    assert.equal(verdictSchema.safeParse({ ...valid, reason_text: "x".repeat(241) }).success, false);
  });

  it("rejects an empty reason, which is indistinguishable from a broken judge", () => {
    assert.equal(verdictSchema.safeParse({ ...valid, reason_text: "" }).success, false);
  });

  it("rejects confidence outside 0..1", () => {
    assert.equal(verdictSchema.safeParse({ ...valid, confidence: 1.4 }).success, false);
  });
});

describe("CAIP identifiers", () => {
  const token = "0xAbC0000000000000000000000000000000000001";

  it("builds and parses an account", () => {
    const account = caip10(296, token);
    assert.equal(account, "eip155:296:0xabc0000000000000000000000000000000000001");
    assert.deepEqual(parseCaip10(account), {
      chainId: 296,
      address: "0xabc0000000000000000000000000000000000001",
    });
  });

  it("builds and parses an asset", () => {
    const asset = caip19Erc20(296, token);
    assert.equal(asset, "eip155:296/erc20:0xabc0000000000000000000000000000000000001");
    assert.equal(parseCaip19Erc20(asset).chainId, 296);
  });

  it("rejects a malformed address rather than writing it to ENS", () => {
    assert.throws(() => caip10(296, "0x1234"), /hex address/);
  });

  it("rejects a malformed record on the way back in", () => {
    assert.throws(() => parseCaip10("eip155:296"), /Malformed/);
    assert.throws(() => parseCaip19Erc20(caip10(296, token)), /Malformed/);
  });

  it("round-trips an HCS topic URI", () => {
    const uri = hcsUri(296, "0.0.123456");
    assert.equal(uri, "hcs://296/0.0.123456");
    assert.deepEqual(parseHcsUri(uri), { chainId: 296, topicId: "0.0.123456" });
  });

  it("rejects something that is not a Hedera entity id", () => {
    assert.throws(() => hcsUri(296, "123456"), /entity id/);
  });
});

describe("explorer links", () => {
  it("points Hedera transactions at HashScan for the right network", () => {
    assert.equal(txUrl(296, "0.0.1@123.456"), "https://hashscan.io/testnet/transaction/0.0.1@123.456");
    assert.equal(txUrl(295, "0.0.1@123.456"), "https://hashscan.io/mainnet/transaction/0.0.1@123.456");
  });

  it("points Sepolia at Etherscan", () => {
    assert.equal(txUrl(11155111, "0xdead"), "https://sepolia.etherscan.io/tx/0xdead");
  });

  it("refuses to invent a link for an unknown chain", () => {
    // Rendering a hash with no working link is worse than rendering nothing: a
    // judge who cannot verify a claim assumes it is fake.
    assert.throws(() => txUrl(999999, "0xdead"), /Unknown chain/);
  });

  it("truncates for display without mangling short values", () => {
    assert.equal(truncate("0x1234567890abcdef"), "0x1234…cdef");
    assert.equal(truncate("0x1234"), "0x1234");
  });
});
