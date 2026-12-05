import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { HandleHash, Pass1Score } from "@scout/shared";
import { DEFAULT_SHORTLIST, shortlist } from "../src/screen/pass1.js";
import { pass2 } from "../src/screen/pass2.js";
import { RUBRIC, RUBRIC_HASH, assertRubric } from "../src/screen/rubric.js";
import { costOf } from "../src/pricing.js";

const HASH = `0x${"11".repeat(32)}` as HandleHash;

const score = (persistence: number, ceiling: number): Pass1Score => ({
  persistence,
  ceiling,
  reason: "r",
  model: "m",
  costUsd: "0.000001",
});

/** Fails the test if the model is called at all. */
const forbiddenClient = {
  parse: async () => {
    throw new Error("the model was called when the answer was already known");
  },
};

const input = {
  candidate: {
    surface: "x" as const,
    firstSeenAt: "2026-01-01T00:00:00.000Z",
    metrics: {
      followers: 400,
      postsLast90d: 60,
      activeWeeksLast26: 22,
      medianReplies: 4,
      uniqueRepliers90d: 90,
      topReplierShare: 0.08,
      followerSlope90d: 1.2,
      engagementSlope90d: 0.9,
    },
  },
  recentPosts: [],
  alreadyNoted: false,
  inbound: false,
  standardStreamMinor: "5000000",
};

describe("the rubric", () => {
  it("hashes to something stable and publishable", () => {
    assert.match(RUBRIC_HASH, /^0x[0-9a-f]{64}$/);
    assert.doesNotThrow(() => assertRubric(RUBRIC_HASH));
  });

  it("stops a run pinned to a different version", () => {
    // Half a sweep under one set of rules and half under another is not a
    // sweep, and it is not a backtest either.
    assert.throws(() => assertRubric(`0x${"00".repeat(32)}`), /Rubric mismatch/);
  });

  it("ignores an unpinned run", () => {
    assert.doesNotThrow(() => assertRubric(undefined));
  });

  it("says declining is the default, in those words", () => {
    // The single instruction the portfolio depends on most.
    assert.match(RUBRIC, /Declining is the default/);
    assert.match(RUBRIC, /thin case is a decline/);
  });
});

describe("the shortlist", () => {
  it("never lets a high ceiling rescue a low persistence score", () => {
    const kept = shortlist([
      { pass1: score(80, 50) },
      { pass1: score(20, 99) },
    ]);
    assert.equal(kept.length, 1);
    assert.equal(kept[0]?.pass1?.persistence, 80);
  });

  it("drops a candidate that will persist but cannot grow", () => {
    const kept = shortlist([{ pass1: score(90, 10) }]);
    assert.deepEqual(kept, []);
  });

  it("ranks by persistence, not by ceiling", () => {
    const kept = shortlist([{ pass1: score(60, 95) }, { pass1: score(85, 50) }]);
    assert.equal(kept[0]?.pass1?.persistence, 85);
  });

  it("skips anything the wide pass never scored", () => {
    assert.deepEqual(shortlist([{ pass1: null }]), []);
  });

  it("takes no more than it was asked for", () => {
    const many = Array.from({ length: 50 }, () => ({ pass1: score(90, 90) }));
    assert.equal(shortlist(many, { ...DEFAULT_SHORTLIST, take: 7 }).length, 7);
  });
});

describe("what the deep pass refuses to think about", () => {
  it("declines an inbound request without asking the model", async () => {
    // Sourcing is outbound only, and it is enforced here rather than in the
    // rubric so that no amount of good posting history can argue with it.
    const { decision } = await pass2(
      { client: forbiddenClient as never },
      HASH,
      { ...input, inbound: true },
    );
    assert.equal(decision.verdict, "decline");
    assert.equal(decision.reason, "DECLINE_INBOUND");
    assert.equal(decision.offerStreamMinor, "0");
    assert.equal(decision.costUsd, "0.000000");
  });

  it("declines a candidate who already holds a note", async () => {
    const { decision } = await pass2(
      { client: forbiddenClient as never },
      HASH,
      { ...input, alreadyNoted: true },
    );
    assert.equal(decision.reason, "DECLINE_INELIGIBLE");
  });

  it("stamps every decision with the rubric it was made under", async () => {
    const { decision } = await pass2(
      { client: forbiddenClient as never },
      HASH,
      { ...input, inbound: true },
    );
    assert.equal(decision.rubricHash, RUBRIC_HASH);
  });
});

describe("pricing", () => {
  it("prices from reported tokens, cache reads included", () => {
    const usd = costOf("claude-opus-5-5", {
      input_tokens: 1_000,
      output_tokens: 200,
      cache_read_input_tokens: 10_000,
    });
    // 1000*4 + 200*20 + 10000*0.4 = 12,000 per million = $0.012
    assert.equal(usd, "0.012000");
  });

  it("rounds a cost up, never down", () => {
    const usd = costOf("claude-haiku-5-5", { input_tokens: 1, output_tokens: 0 });
    assert.equal(Number(usd) > 0, true);
  });

  it("refuses to bill against a model with no published price", () => {
    assert.throws(() => costOf("claude-made-up", { input_tokens: 1, output_tokens: 1 }), /No published price/);
  });
});
