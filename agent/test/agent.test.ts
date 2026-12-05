import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { Brief, Candidate, FitScore, HandleHash, Negotiation } from "@scout/shared";
import { toMinor } from "@scout/shared";
import { assess } from "../src/assess/assess.js";
import { RUBRIC, RUBRIC_HASH, assertRubric } from "../src/assess/rubric.js";
import { renderBrief, renderForAssessment, renderForFit } from "../src/assess/prompt.js";
import { DEFAULT_SHORTLIST, shortlist } from "../src/discover/fit.js";
import { MIN_FOLLOWERS, ineligible, normalizeHandle } from "../src/eligibility.js";
import { priceFor } from "../src/price/ceiling.js";
import { POLICY, POLICY_HASH, assertPolicy } from "../src/negotiate/policy.js";
import {
  CONCESSION_BPS,
  MAX_TURNS,
  apply,
  begin,
  concede,
  next,
  settledMinor,
  type NegotiationState,
} from "../src/negotiate/concede.js";
import { FloorBook } from "../src/floorbook/index.js";
import { costOf } from "../src/pricing.js";

const HASH = `0x${"11".repeat(32)}` as HandleHash;
const OTHER = `0x${"22".repeat(32)}` as HandleHash;

const brief: Brief = {
  id: "tinybase-dec",
  business: "Tinybase",
  businessAddress: `0x${"ab".repeat(20)}`,
  product: "A hosted Postgres branch per pull request.",
  audience: "Backend engineers on small teams who already run Postgres.",
  conversionDef: "a free-trial signup",
  valuePerConversionMinor: toMinor("8").toString(),
  targetMarginBps: 6_000,
  budgetMinor: toMinor("1600").toString(),
  deadline: "2026-12-20",
  excludeHandles: ["@BigCompetitor"],
  createdAt: "2026-12-05T00:00:00.000Z",
};

const metrics: Candidate["metrics"] = {
  followers: 6_000,
  postsLast90d: 60,
  activeWeeksLast26: 22,
  observedReachRate: 0.05,
  medianReplies: 4,
  uniqueRepliers90d: 90,
  topReplierShare: 0.08,
  sponsoredPostsLast90d: 1,
  followerSlope90d: 1.2,
};

const candidate = { surface: "x" as const, metrics, rateCardMinor: toMinor("150").toString() };

const eligibility = {
  candidate: { handle: "@smallcreator", handleHash: HASH, metrics },
  optedOut: new Set<string>(),
  alreadyQuoted: new Set<string>(),
  inbound: false,
};

const assessInput = { brief, candidate, recentPosts: [], slateAudiences: [] };

/** Fails the test if the model is called at all. */
const forbiddenClient = {
  parse: async () => {
    throw new Error("the model was called when the answer was already known");
  },
};

function fakeClient(outputs: unknown[]) {
  let i = 0;
  return {
    calls: 0,
    parse: async function (this: { calls: number }) {
      const parsed = outputs[Math.min(i, outputs.length - 1)];
      i += 1;
      return {
        parsed_output: parsed,
        usage: {
          input_tokens: 4_000,
          output_tokens: 300,
          cache_read_input_tokens: 3_800,
          cache_creation_input_tokens: 0,
        },
      };
    },
  };
}

const goodOutput = {
  verdict: "pursue",
  reason: "PURSUE_STRONG_FIT",
  fit_score: 70,
  conv_rate_est: { low: 0.08, mid: 0.11, high: 0.15 },
  confidence: "medium",
  rationale: "Replies are about Postgres costs, not features. Audience is the brief's audience.",
};

describe("the rubric", () => {
  it("hashes to something stable and publishable", () => {
    assert.match(RUBRIC_HASH, /^0x[0-9a-f]{64}$/);
    assert.doesNotThrow(() => assertRubric(RUBRIC_HASH));
  });

  it("stops a campaign pinned to a different version", () => {
    assert.throws(() => assertRubric(`0x${"00".repeat(32)}`), /Rubric mismatch/);
  });

  it("ignores an unpinned run", () => {
    assert.doesNotThrow(() => assertRubric(undefined));
  });

  it("tells the model it does not set prices, in those words", () => {
    // The single instruction the product's central claim depends on.
    assert.match(RUBRIC, /never\*\* asked for a price/);
    assert.match(RUBRIC, /must not suggest one/);
  });

  it("says a bare follower count is not evidence", () => {
    assert.match(RUBRIC, /Reach is observed, not assumed/);
    assert.match(RUBRIC, /looks like evidence and is not/);
  });

  it("keeps DECLINE_INELIGIBLE out of the model's hands", () => {
    assert.match(RUBRIC, /`DECLINE_INELIGIBLE` is not yours to use/);
  });
});

describe("the negotiation policy", () => {
  it("hashes to something stable and publishable", () => {
    assert.match(POLICY_HASH, /^0x[0-9a-f]{64}$/);
    assert.doesNotThrow(() => assertPolicy(POLICY_HASH));
    assert.throws(() => assertPolicy(`0x${"00".repeat(32)}`), /policy mismatch/i);
  });

  it("states the turn cap and the permanence of a no", () => {
    assert.match(POLICY, /\*\*6\*\* per creator/);
    assert.match(POLICY, /\*\*0, permanently\*\*/);
  });

  it("forbids implying a budget or an urgency we do not have", () => {
    assert.match(POLICY, /Never imply a budget we do not have/);
    assert.match(POLICY, /Never imply urgency we have not been given/);
  });

  it("agrees with the code about the turn cap", () => {
    // A policy that says six and a runtime that allows eight is worse than no
    // policy, because the hash makes the claim checkable.
    assert.equal(MAX_TURNS, 6);
  });
});

describe("eligibility", () => {
  it("lets an ordinary candidate through", () => {
    assert.equal(ineligible({ brief, ...eligibility }), null);
  });

  it("refuses an inbound request however good the numbers are", () => {
    const r = ineligible({ brief, ...eligibility, inbound: true });
    assert.equal(r?.reason, "DECLINE_INELIGIBLE");
    assert.match(r!.rationale, /does not take applications/);
  });

  it("honours the brief's exclusion list whatever the decoration or case", () => {
    for (const handle of ["@bigcompetitor", "BigCompetitor", "  @BIGCOMPETITOR "]) {
      const r = ineligible({
        brief,
        ...eligibility,
        candidate: { ...eligibility.candidate, handle },
      });
      assert.equal(r?.reason, "DECLINE_INELIGIBLE", `${handle} slipped through`);
    }
  });

  it("never re-approaches somebody who said no", () => {
    const r = ineligible({ brief, ...eligibility, optedOut: new Set([HASH]) });
    assert.match(r!.rationale, /refused or opted out/);
  });

  it("quotes a creator once per brief", () => {
    const r = ineligible({ brief, ...eligibility, alreadyQuoted: new Set([HASH]) });
    assert.match(r!.rationale, /Already quoted/);
  });

  it("declines below the minimum audience", () => {
    const small = { ...metrics, followers: MIN_FOLLOWERS - 1 };
    const r = ineligible({
      brief,
      ...eligibility,
      candidate: { ...eligibility.candidate, metrics: small },
    });
    assert.equal(r?.reason, "DECLINE_INELIGIBLE");
  });

  it("normalizes handles the way a surface writes them", () => {
    assert.equal(normalizeHandle("  @Someone "), "someone");
    assert.equal(normalizeHandle("@@someone"), "someone");
  });
});

describe("the shortlist", () => {
  const withFit = (fit: number): { fit: FitScore } => ({
    fit: { fit, reason: "r", model: "m", costUsd: "0.000001" },
  });

  it("keeps only what clears the fit floor", () => {
    const kept = shortlist([withFit(90), withFit(54), withFit(55)]);
    assert.deepEqual(kept.map((c) => c.fit.fit), [90, 55]);
  });

  it("ranks by fit and nothing else", () => {
    const kept = shortlist([withFit(60), withFit(95), withFit(80)]);
    assert.deepEqual(kept.map((c) => c.fit.fit), [95, 80, 60]);
  });

  it("drops unscored candidates rather than guessing at them", () => {
    assert.equal(shortlist([{ fit: null }, withFit(90)]).length, 1);
  });

  it("takes at most the configured number", () => {
    const many = Array.from({ length: 200 }, () => withFit(90));
    assert.equal(shortlist(many).length, DEFAULT_SHORTLIST.take);
  });
});

describe("what the model is shown", () => {
  it("shows the conversion value but never the budget or the margin", () => {
    const text = renderBrief(brief);
    assert.match(text, /a conversion is worth: 8\.00 USD/);
    assert.ok(!text.includes("1600"), "the budget reached the prompt");
    assert.ok(!text.includes("6000"), "the target margin reached the prompt");
  });

  it("puts reach first and followers last, labelled as context", () => {
    const text = renderForFit(brief, candidate);
    assert.ok(text.indexOf("observed reach rate") < text.indexOf("followers (context only)"));
  });

  it("asks the fit pass to decide nothing", () => {
    assert.match(renderForFit(brief, candidate), /Decide nothing\./);
  });

  it("asks the assessment for no price", () => {
    assert.match(renderForAssessment(assessInput), /No price\./);
  });

  it("identifies slate neighbours by hash prefix, never by handle", () => {
    const text = renderForAssessment({
      ...assessInput,
      slateAudiences: [{ handleHash: OTHER, summary: "Rust systems people" }],
    });
    assert.match(text, /0x22222222: Rust systems people/);
    assert.ok(!text.includes("smallcreator"));
  });
});

describe("the ceiling, applied to a candidate", () => {
  it("maps the brief and the metrics onto the engine's inputs", () => {
    const p = priceFor(brief, metrics, 70, { low: 0.08, mid: 0.11, high: 0.15 }, null);
    assert.equal(p.conversions.mid, 23);
    assert.equal(p.ceilingMinor, toMinor("73.60"));
  });

  it("opens below the ceiling even against a rate card well above it", () => {
    const p = priceFor(brief, metrics, 70, { low: 0.08, mid: 0.11, high: 0.15 }, toMinor("150"));
    assert.ok(p.openAtMinor < p.ceilingMinor);
  });
});

describe("the deep pass", () => {
  it("never calls the model for a decision that is ours already", async () => {
    const { assessment } = await assess(
      { client: forbiddenClient as never },
      brief,
      HASH,
      assessInput,
      { ...eligibility, inbound: true },
    );
    assert.equal(assessment.verdict, "decline");
    assert.equal(assessment.reason, "DECLINE_INELIGIBLE");
    assert.equal(assessment.model, "rule");
    assert.equal(assessment.costUsd, "0.000000");
    assert.equal(assessment.ceilingMinor, "0");
  });

  it("computes the ceiling itself from what the model judged", async () => {
    const client = fakeClient([goodOutput]);
    const { assessment } = await assess(
      { client: client as never, now: () => new Date("2026-12-05T12:00:00.000Z") },
      brief,
      HASH,
      { ...assessInput, candidate: { ...candidate, rateCardMinor: null } },
      eligibility,
    );
    assert.equal(assessment.verdict, "pursue");
    assert.equal(assessment.ceilingMinor, toMinor("73.60").toString());
    assert.ok(BigInt(assessment.openAtMinor) < BigInt(assessment.ceilingMinor));
    assert.equal(assessment.rubricHash, RUBRIC_HASH);
    assert.equal(assessment.decidedAt, "2026-12-05T12:00:00.000Z");
  });

  it("overrules a pursue whose rate card is above the ceiling", async () => {
    // The model is good at reading an audience and has no standing on whether a
    // number is affordable. The arithmetic wins.
    const client = fakeClient([goodOutput]);
    const { assessment } = await assess(
      { client: client as never },
      brief,
      HASH,
      assessInput, // rate card is $150, ceiling is $73.60
      eligibility,
    );
    assert.equal(assessment.verdict, "decline");
    assert.equal(assessment.reason, "DECLINE_OVER_CEILING");
    assert.equal(assessment.openAtMinor, "0");
    // The judgement itself is preserved, so the slate can still show the working.
    assert.equal(assessment.fitScore, 70);
  });

  it("retries a self-contradicting answer instead of patching it", async () => {
    const client = fakeClient([
      { ...goodOutput, reason: "DECLINE_LOW_INTENT" }, // pursue carrying a decline code
      goodOutput,
    ]);
    const { assessment } = await assess(
      { client: client as never },
      brief,
      HASH,
      { ...assessInput, candidate: { ...candidate, rateCardMinor: null } },
      eligibility,
    );
    assert.equal(assessment.reason, "PURSUE_STRONG_FIT");
  });

  it("gives up rather than publishing a repaired judgement", async () => {
    const client = fakeClient([{ ...goodOutput, reason: "DECLINE_LOW_INTENT" }]);
    await assert.rejects(
      assess({ client: client as never }, brief, HASH, assessInput, eligibility),
      /no valid assessment/,
    );
  });

  it("bills the call from the reported token counts", async () => {
    const client = fakeClient([goodOutput]);
    const { assessment, cacheReads } = await assess(
      { client: client as never },
      brief,
      HASH,
      { ...assessInput, candidate: { ...candidate, rateCardMinor: null } },
      eligibility,
    );
    assert.equal(cacheReads, 3_800);
    assert.equal(
      assessment.costUsd,
      costOf("claude-opus-5-5", {
        input_tokens: 4_000,
        output_tokens: 300,
        cache_read_input_tokens: 3_800,
        cache_creation_input_tokens: 0,
      }),
    );
  });
});

describe("the concession engine", () => {
  const CEILING = toMinor("73.60");
  const OPEN = toMinor("40");

  function run(replies: Parameters<typeof next>[1][]): NegotiationState {
    let state = begin(OPEN, CEILING);
    state = apply(state, next(state, null));
    for (const reply of replies) {
      const move = next(state, reply);
      state = apply(state, move);
      if (state.outcome !== null) break;
    }
    return state;
  }

  it("refuses to open above the ceiling", () => {
    assert.throws(() => begin(CEILING + 1n, CEILING), /unaffordable figure/);
  });

  it("opens where it was told to", () => {
    const state = apply(begin(OPEN, CEILING), next(begin(OPEN, CEILING), null));
    assert.deepEqual(state.offers, [OPEN]);
  });

  it("never names a figure above the ceiling, however high the ask", () => {
    let state = begin(OPEN, CEILING);
    state = apply(state, next(state, null));
    for (let i = 0; i < MAX_TURNS * 2 && state.outcome === null; i += 1) {
      const move = next(state, { kind: "ask", priceMinor: toMinor("500") });
      if (move.kind === "counter" || move.kind === "accept") {
        assert.ok(move.priceMinor <= CEILING, `named ${move.priceMinor} against ${CEILING}`);
      }
      state = apply(state, move);
    }
    assert.equal(state.outcome, "over_ceiling");
  });

  it("walks away on camera when a creator holds above the ceiling", () => {
    const state = run([
      { kind: "ask", priceMinor: toMinor("95") },
      { kind: "ask", priceMinor: toMinor("95") },
      { kind: "ask", priceMinor: toMinor("95") },
      { kind: "ask", priceMinor: toMinor("95") },
      { kind: "ask", priceMinor: toMinor("95") },
      { kind: "ask", priceMinor: toMinor("95") },
    ]);
    assert.equal(state.outcome, "over_ceiling");
    assert.equal(settledMinor(state), null);
  });

  it("stops permanently on a no, before anything else is considered", () => {
    const state = run([{ kind: "refuse" }]);
    assert.equal(state.outcome, "refused");
    assert.throws(() => next(state, { kind: "ask", priceMinor: 1n }), /already refused/);
  });

  it("treats silence as a walk-away rather than a reason to try again", () => {
    assert.equal(run([{ kind: "silence" }]).outcome, "no_reply");
  });

  it("never pays more than the creator asked", () => {
    const state = run([{ kind: "ask", priceMinor: toMinor("30") }]);
    assert.equal(state.outcome, "agreed");
    assert.equal(settledMinor(state), toMinor("30"));
  });

  it("settles when their accept lands on our standing offer", () => {
    const state = run([{ kind: "accept" }]);
    assert.equal(settledMinor(state), OPEN);
  });

  it("concedes in shrinking steps that converge", () => {
    let state = begin(OPEN, CEILING);
    state = apply(state, next(state, null));
    const ask = toMinor("73.60");
    const steps: bigint[] = [];
    while (state.outcome === null) {
      const move = next(state, { kind: "ask", priceMinor: ask });
      state = apply(state, move);
      if (move.kind === "counter") steps.push(move.priceMinor);
    }
    for (let i = 1; i < steps.length; i += 1) {
      const prev = (steps[i - 1] as bigint) - (i === 1 ? OPEN : (steps[i - 2] as bigint));
      const curr = (steps[i] as bigint) - (steps[i - 1] as bigint);
      assert.ok(curr <= prev, `step ${i} grew: ${curr} after ${prev}`);
    }
    assert.equal(state.outcome, "agreed");
  });

  it("respects the turn cap", () => {
    const state = run(
      Array.from({ length: 20 }, () => ({ kind: "ask" as const, priceMinor: toMinor("73") })),
    );
    assert.ok(state.turns <= MAX_TURNS, `used ${state.turns} turns`);
    assert.notEqual(state.outcome, null);
  });

  it("takes an affordable ask rather than squeezing on the last turn", () => {
    const state = run([
      { kind: "ask", priceMinor: toMinor("73") },
      { kind: "ask", priceMinor: toMinor("73") },
      { kind: "ask", priceMinor: toMinor("73") },
      { kind: "ask", priceMinor: toMinor("73") },
      { kind: "ask", priceMinor: toMinor("73") },
    ]);
    assert.equal(state.outcome, "agreed");
    assert.equal(settledMinor(state), toMinor("73"));
  });

  it("always moves by at least one minor unit, so a tiny gap cannot stall", () => {
    assert.equal(concede(100n, 101n, 1_000n), 101n);
    assert.equal(concede(100n, 100n, 1_000n), 100n);
  });

  it("caps a concession at the ceiling even when the ask is higher", () => {
    assert.equal(concede(0n, 1_000n, 10n), 4n);
    assert.equal(concede(9n, 1_000n, 10n), 10n);
  });

  it("closes the configured fraction of the gap", () => {
    assert.equal(CONCESSION_BPS, 4_000);
    assert.equal(concede(toMinor("40"), toMinor("90"), toMinor("80")), toMinor("56"));
  });

  it("refuses to record a settlement above the ceiling", () => {
    const state = apply(begin(OPEN, CEILING), { kind: "open", priceMinor: OPEN });
    assert.throws(
      () => apply(state, { kind: "accept", priceMinor: CEILING + 1n }),
      /Refusing to record/,
    );
  });
});

describe("the floor book", () => {
  const negotiation = (
    handleHash: HandleHash,
    settled: string | null,
    outcome: Negotiation["outcome"],
  ): Negotiation => ({
    briefId: brief.id,
    handleHash,
    openedAtMinor: toMinor("40").toString(),
    askedMinor: toMinor("90").toString(),
    settledMinor: settled,
    turns: 4,
    elapsedSeconds: 900,
    outcome,
    transcriptHash: `0x${"cd".repeat(32)}`,
    concessionPath: [],
    closedAt: "2026-12-05T00:00:00.000Z",
  });

  it("remembers a refusal permanently, across every later brief", () => {
    const book = new FloorBook();
    book.record("devtools", negotiation(HASH, null, "refused"));
    assert.equal(book.hasRefused(HASH), true);
    assert.equal(book.hasRefused(OTHER), false);
    assert.equal(ineligible({ brief, ...eligibility, optedOut: book.optedOut() })?.reason, "DECLINE_INELIGIBLE");
  });

  it("opens at the median of what settled, not the minimum", () => {
    const book = new FloorBook();
    book.record("devtools", negotiation(HASH, toMinor("40").toString(), "agreed"));
    book.record("devtools", negotiation(OTHER, toMinor("70").toString(), "agreed"));
    book.record("devtools", negotiation(HASH, toMinor("100").toString(), "agreed"));
    assert.equal(book.suggestedOpenMinor("devtools"), toMinor("70"));
  });

  it("has nothing to suggest in a niche it has never worked", () => {
    assert.equal(new FloorBook().suggestedOpenMinor("knitting"), null);
  });

  it("counts refusals as well as agreements, so the rates mean something", () => {
    const book = new FloorBook();
    book.record("devtools", negotiation(HASH, toMinor("40").toString(), "agreed"));
    book.record("devtools", negotiation(OTHER, null, "refused"));
    const [row] = book.bands();
    assert.equal(row!.agreeRate, 0.5);
    assert.equal(row!.samples, 1);
  });

  it("publishes a band only once there are enough deals to hide behind", () => {
    const book = new FloorBook();
    book.record("devtools", negotiation(HASH, toMinor("68").toString(), "agreed"));
    assert.equal(book.bands()[0]!.band, null);

    book.record("devtools", negotiation(OTHER, toMinor("72").toString(), "agreed"));
    book.record("devtools", negotiation(HASH, toMinor("55").toString(), "agreed"));
    assert.equal(book.bands()[0]!.band, "50-80");
  });

  it("reports the over-ceiling rate, which is how a brief learns its budget is wrong", () => {
    const book = new FloorBook();
    book.record("devtools", negotiation(HASH, null, "over_ceiling"));
    book.record("devtools", negotiation(OTHER, null, "over_ceiling"));
    book.record("devtools", negotiation(HASH, toMinor("60").toString(), "agreed"));
    const [row] = book.bands();
    assert.ok(Math.abs(row!.overCeilingRate - 2 / 3) < 1e-9);
  });
});
