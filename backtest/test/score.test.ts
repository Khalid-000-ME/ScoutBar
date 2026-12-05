import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { Decision, HandleHash } from "@scout/shared";
import { PERIODS_BEFORE_LAPSE, PERIODS_IF_STILL_ACTIVE, score } from "../src/outcomes.js";
import { render } from "../src/report.js";

const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as HandleHash;

const decide = (n: number, verdict: "back" | "decline", stream = "5000000"): Decision => ({
  handleHash: hash(n),
  verdict,
  reason: verdict === "back" ? "BACK_SUSTAINED_RHYTHM" : "DECLINE_BURST_ONLY",
  persistence: verdict === "back" ? 70 : 20,
  ceiling: 60,
  rationale: "r",
  offerStreamMinor: verdict === "back" ? stream : "0",
  confidence: "medium",
  decidedAt: "2025-12-05T00:00:00.000Z",
  model: "m",
  rubricHash: `0x${"ab".repeat(32)}`,
  costUsd: "0.01",
});

const outcome = (n: number, stillActive: boolean, placement = "0") => ({
  handleHash: hash(n),
  stillActive,
  followers: 1000,
  medianReplies: 5,
  placementValueMinor: placement,
});

const wrap = (entries: ReturnType<typeof outcome>[]) => ({
  v: 1 as const,
  snapshotAsOf: "2025-12-05T00:00:00.000Z",
  collectedAt: "2026-12-05T00:00:00.000Z",
  entries,
});

describe("scoring a backtest", () => {
  it("counts a backing correct only if they kept going", () => {
    const r = score([decide(1, "back"), decide(2, "back")], wrap([outcome(1, true), outcome(2, false)]));
    assert.equal(r.backed, 2);
    assert.equal(r.hitRate, 0.5);
  });

  it("counts a decline correct only if they stopped", () => {
    const r = score([decide(1, "decline"), decide(2, "decline")], wrap([outcome(1, false), outcome(2, true)]));
    assert.equal(r.declineAccuracy, 0.5);
  });

  it("reports the base rate the screener has to beat", () => {
    // Without this number a hit rate is unreadable: 60% is excellent against a
    // 20% base rate and worthless against a 70% one.
    const r = score(
      [decide(1, "back"), decide(2, "decline"), decide(3, "decline")],
      wrap([outcome(1, true), outcome(2, true), outcome(3, false)]),
    );
    assert.equal(r.baseRate, 2 / 3);
  });

  it("drops a decision with no outcome rather than guessing one", () => {
    const r = score([decide(1, "back"), decide(99, "back")], wrap([outcome(1, true)]));
    assert.equal(r.decided, 1);
    assert.equal(r.hitRate, 1);
  });

  it("charges a quitter one period and a stayer a full year", () => {
    // The entire argument for a stream over a lump sum. If this were charged as
    // twelve periods for everyone, the portfolio would look four times more
    // expensive than it is.
    const r = score([decide(1, "back"), decide(2, "back")], wrap([outcome(1, true), outcome(2, false)]));
    const expected = 5_000_000n * BigInt(PERIODS_IF_STILL_ACTIVE) + 5_000_000n * BigInt(PERIODS_BEFORE_LAPSE);
    assert.equal(r.wouldHavePaidMinor, expected.toString());
  });

  it("values only the placements it actually holds", () => {
    const r = score(
      [decide(1, "back"), decide(2, "decline")],
      wrap([outcome(1, true, "200000000"), outcome(2, true, "900000000")]),
    );
    assert.equal(r.placementsWorthMinor, "200000000");
  });

  it("surfaces the ones it declined that became something", () => {
    const r = score(
      [decide(1, "decline"), decide(2, "decline")],
      wrap([outcome(1, true, "50000000"), outcome(2, true, "900000000")]),
    );
    assert.equal(r.biggestMisses.length, 2);
    assert.equal(r.biggestMisses[0]?.handleHash, hash(2));
  });

  it("surfaces the ones it backed that stopped", () => {
    const r = score([decide(1, "back"), decide(2, "back")], wrap([outcome(1, false), outcome(2, true)]));
    assert.equal(r.worstCalls.length, 1);
    assert.equal(r.worstCalls[0]?.handleHash, hash(1));
  });

  it("survives a pool where nothing was backed", () => {
    const r = score([decide(1, "decline")], wrap([outcome(1, false)]));
    assert.equal(r.hitRate, 0);
    assert.equal(r.wouldHavePaidMinor, "0");
  });
});

describe("the printed report", () => {
  it("prints the misses, not just the hits", () => {
    const r = score(
      [decide(1, "back"), decide(2, "decline")],
      wrap([outcome(1, false), outcome(2, true, "900000000")]),
    );
    const text = render(r);
    assert.match(text, /Backed, and they stopped/);
    assert.match(text, /Declined, and they became something/);
  });

  it("prints the base rate beside the hit rate", () => {
    const text = render(score([decide(1, "back")], wrap([outcome(1, true)])));
    assert.match(text, /the bar/);
  });
});
