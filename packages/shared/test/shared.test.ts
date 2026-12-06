import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { z } from "zod";
import {
  assertDecisionConsistent,
  assessmentSchema,
  briefSchema,
  campaignSubname,
  canWrite,
  ceilingFor,
  commissionMinor,
  costPerConversionMinor,
  DECLINE_CODES,
  isPermanentDecline,
  MIN_BAND_SAMPLES,
  openAt,
  priceBand,
  PUBLISHED_SCHEMAS,
  PURSUE_CODES,
  REASON_CODES,
  REASON_LABEL,
  rosterSubname,
  SCOUT_KEYS,
  toMinor,
  verdictFor,
  WRITE_ONCE_KEYS,
} from "../src/index.js";

const HASH = `0x${"ab".repeat(32)}` as const;

describe("reason codes", () => {
  it("forces a verdict for every code, with no overlap", () => {
    for (const code of PURSUE_CODES) assert.equal(verdictFor(code), "pursue");
    for (const code of DECLINE_CODES) assert.equal(verdictFor(code), "decline");
    const overlap = PURSUE_CODES.filter((c) => (DECLINE_CODES as readonly string[]).includes(c));
    assert.deepEqual(overlap, []);
  });

  it("labels every code, so nothing reaches the slate as a raw constant", () => {
    for (const code of REASON_CODES) {
      assert.ok(REASON_LABEL[code], `no label for ${code}`);
    }
    assert.equal(Object.keys(REASON_LABEL).length, REASON_CODES.length);
  });

  it("rejects a decision whose verdict contradicts its reason", () => {
    assert.throws(
      () => assertDecisionConsistent({ verdict: "pursue", reason: "DECLINE_WRONG_AUDIENCE" }),
      /contradicts/,
    );
    assert.throws(() => assertDecisionConsistent({ verdict: "pursue", reason: "NOPE" }), /unknown/);
    assertDecisionConsistent({ verdict: "decline", reason: "DECLINE_WRONG_AUDIENCE" });
  });

  it("treats ineligibility, and only ineligibility, as permanent", () => {
    assert.equal(isPermanentDecline("DECLINE_INELIGIBLE"), true);
    assert.equal(isPermanentDecline("DECLINE_WRONG_AUDIENCE"), false);
    assert.equal(isPermanentDecline("PURSUE_STRONG_FIT"), false);
  });
});

describe("the assessment schema", () => {
  const good = {
    verdict: "pursue" as const,
    reason: "PURSUE_STRONG_FIT" as const,
    fit_score: 70,
    conv_rate_est: { low: 0.08, mid: 0.11, high: 0.15 },
    confidence: "medium" as const,
    rationale: "Audience is self-hosting hobbyists, which is exactly the brief.",
  };

  it("accepts a well-formed assessment", () => {
    assert.equal(assessmentSchema.parse(good).fit_score, 70);
  });

  it("refuses a pursue carrying a decline code", () => {
    const r = assessmentSchema.safeParse({ ...good, reason: "DECLINE_LOW_INTENT" });
    assert.equal(r.success, false);
  });

  it("refuses a conversion estimate that is not ordered", () => {
    const r = assessmentSchema.safeParse({
      ...good,
      conv_rate_est: { low: 0.2, mid: 0.11, high: 0.15 },
    });
    assert.equal(r.success, false);
  });

  it("refuses high confidence behind a wide range", () => {
    const r = assessmentSchema.safeParse({
      ...good,
      confidence: "high",
      conv_rate_est: { low: 0.02, mid: 0.2, high: 0.4 },
    });
    assert.equal(r.success, false);
  });

  it("refuses a pursue resting on a zero fit score", () => {
    const r = assessmentSchema.safeParse({ ...good, fit_score: 0 });
    assert.equal(r.success, false);
  });

  it("requires a rationale, because a decline with no reason is just a shrug", () => {
    assert.equal(assessmentSchema.safeParse({ ...good, rationale: "" }).success, false);
  });
});

describe("the brief schema", () => {
  const good = {
    business: "Tinybase",
    businessAddress: `0x${"11".repeat(20)}`,
    product: "A hosted Postgres branch per pull request.",
    audience: "Backend engineers on small teams who already use Postgres.",
    conversionDef: "a free-trial signup",
    valuePerConversionMinor: "8000000",
    targetMarginBps: 6_000,
    budgetMinor: "1600000000",
    deadline: "2026-12-20",
    excludeHandles: [],
  };

  it("accepts a well-formed brief", () => {
    assert.equal(briefSchema.parse(good).targetMarginBps, 6_000);
  });

  it("refuses a hundred-percent margin, which has no ceiling under it", () => {
    assert.equal(briefSchema.safeParse({ ...good, targetMarginBps: 10_000 }).success, false);
  });

  it("refuses a value per conversion that is not integer minor units", () => {
    assert.equal(
      briefSchema.safeParse({ ...good, valuePerConversionMinor: "8.00" }).success,
      false,
    );
  });
});

describe("the walk-away price engine", () => {
  // The worked example from the PRD: 6,000 followers, 5% reach, fit 0.7,
  // conv 8-15% mid 11%, $8 a conversion, 60% target margin.
  const worked = ceilingFor({
    followers: 6_000,
    observedReachRate: 0.05,
    fitScore: 70,
    convRateEst: { low: 0.08, mid: 0.11, high: 0.15 },
    valuePerConversionMinor: toMinor("8"),
    targetMarginBps: 6_000,
  });

  it("reproduces the worked example end to end", () => {
    assert.equal(worked.reachable, 300);
    assert.equal(Math.round(worked.relevantAudience), 210);
    assert.equal(worked.conversions.mid, 23);
    assert.equal(worked.maxValueMinor, 184_000_000n); // $184.00
    assert.equal(worked.ceilingMinor, 73_600_000n); // $73.60
  });

  it("gives a conversion range, not a point", () => {
    assert.equal(worked.conversions.low, 16);
    assert.equal(worked.conversions.high, 31);
    assert.ok(worked.conversions.low < worked.conversions.mid);
    assert.ok(worked.conversions.mid < worked.conversions.high);
  });

  it("floors conversions rather than rounding, so the error is on our side", () => {
    const c = ceilingFor({
      followers: 1_000,
      observedReachRate: 0.1,
      fitScore: 100,
      convRateEst: { low: 0.0199, mid: 0.0199, high: 0.0199 },
      valuePerConversionMinor: 10_000n,
      targetMarginBps: 5_000,
    });
    // 1000 * 0.1 * 1.0 * 0.0199 = 1.99 conversions, which is one, not two.
    assert.equal(c.conversions.mid, 1);
  });

  it("scales the ceiling with the margin the business asked to keep", () => {
    const base = {
      followers: 10_000,
      observedReachRate: 0.05,
      fitScore: 50,
      convRateEst: { low: 0.1, mid: 0.1, high: 0.1 },
      valuePerConversionMinor: 1_000n,
    };
    const tight = ceilingFor({ ...base, targetMarginBps: 2_000 });
    const fat = ceilingFor({ ...base, targetMarginBps: 8_000 });
    assert.equal(tight.maxValueMinor, fat.maxValueMinor);
    assert.ok(tight.ceilingMinor > fat.ceilingMinor);
    assert.equal(tight.ceilingMinor, 20_000n);
    assert.equal(fat.ceilingMinor, 5_000n);
  });

  it("refuses inputs that would silently produce a nonsense price", () => {
    const base = {
      followers: 1_000,
      observedReachRate: 0.05,
      fitScore: 50,
      convRateEst: { low: 0.1, mid: 0.1, high: 0.1 },
      valuePerConversionMinor: 1_000n,
      targetMarginBps: 5_000,
    };
    assert.throws(() => ceilingFor({ ...base, followers: -1 }), /non-negative/);
    assert.throws(() => ceilingFor({ ...base, fitScore: 120 }), /fitScore/);
    assert.throws(() => ceilingFor({ ...base, observedReachRate: Number.NaN }), /reach/i);
    assert.throws(() => ceilingFor({ ...base, targetMarginBps: 10_000 }), /targetMarginBps/);
    assert.throws(
      () => ceilingFor({ ...base, convRateEst: { low: 0.5, mid: 0.1, high: 0.9 } }),
      /low <= mid/,
    );
  });
});

describe("the opening offer", () => {
  it("never opens above the ceiling, even against a fat rate card", () => {
    assert.equal(openAt(500_000_000n, 73_600_000n), 44_160_000n);
  });

  it("opens below a rate card that already sits under the ceiling", () => {
    assert.equal(openAt(30_000_000n, 73_600_000n), 18_000_000n);
  });

  it("works with no published rate card at all", () => {
    assert.equal(openAt(null, 10_000_000n), 6_000_000n);
  });

  it("is monotonic in the ceiling and never exceeds it", () => {
    for (const ceiling of [1n, 100n, 73_600_000n, 1_000_000_000n]) {
      assert.ok(openAt(null, ceiling) <= ceiling);
      assert.ok(openAt(999_999_999n, ceiling) <= ceiling);
    }
  });

  it("refuses an open factor that would open at or above the ceiling by accident", () => {
    assert.throws(() => openAt(null, 100n, 0), /openFactorBps/);
    assert.throws(() => openAt(null, 100n, 10_001), /openFactorBps/);
  });
});

describe("cost per conversion and commission", () => {
  it("is the headline number, in minor units", () => {
    assert.equal(costPerConversionMinor(68_000_000n, 23), 2_956_521n); // $2.95
  });

  it("says nothing rather than printing a symbol when the projection is zero", () => {
    assert.equal(costPerConversionMinor(68_000_000n, 0), null);
    assert.equal(costPerConversionMinor(68_000_000n, -3), null);
  });

  it("takes fifteen percent of the deal and not a cent of the creator's fee", () => {
    assert.equal(commissionMinor(70_000_000n, 1_500), 10_500_000n);
    assert.equal(commissionMinor(0n, 1_500), 0n);
    assert.throws(() => commissionMinor(70_000_000n, 10_001), /feeBps/);
  });
});

describe("ENS names and records", () => {
  it("labels a roster name with the hash and never the handle", () => {
    const name = rosterSubname(HASH);
    assert.equal(name, `${"ab".repeat(7)}.roster.scoutbar.eth`);
    assert.ok(!name.includes("@"));
  });

  it("refuses a hash too short to label", () => {
    assert.throws(() => rosterSubname("0xabcd"), /too short/);
  });

  it("refuses a brief id that is not a usable ENS label", () => {
    assert.equal(campaignSubname("tinybase-dec"), "tinybase-dec.campaigns.scoutbar.eth");
    assert.throws(() => campaignSubname("Tinybase Dec"), /usable ENS label/);
  });

  it("lets nobody rewrite a write-once key, the agent included", () => {
    for (const key of WRITE_ONCE_KEYS) {
      for (const writer of ["creator", "agent", "owner"] as const) {
        assert.equal(canWrite(writer, key), false, `${writer} could write ${key}`);
      }
    }
  });

  it("gives the creator their contact and payout, and nothing else", () => {
    assert.equal(canWrite("creator", SCOUT_KEYS.contact), true);
    assert.equal(canWrite("creator", SCOUT_KEYS.payout), true);
    assert.equal(canWrite("creator", SCOUT_KEYS.priceBand), false);
    assert.equal(canWrite("agent", SCOUT_KEYS.priceBand), true);
    assert.equal(canWrite("agent", SCOUT_KEYS.payout), false);
  });
});

describe("the price band on a roster name", () => {
  it("publishes a band, never the exact settled figure", () => {
    const band = priceBand([68_000_000n, 72_000_000n, 55_000_000n]);
    assert.equal(band, "50-80");
    assert.ok(!band!.includes("68"));
  });

  it("publishes nothing at all from too few deals", () => {
    assert.equal(priceBand([68_000_000n]), null);
    assert.equal(priceBand([68_000_000n, 72_000_000n]), null);
    assert.equal(MIN_BAND_SAMPLES, 3);
  });
});

/**
 * The privacy corpus.
 *
 * Enforced structurally rather than by convention, because "remember not to put
 * the handle in the HCS message" is a rule that survives exactly as long as the
 * person who wrote it. Walking the schemas means a new field called `username`
 * fails the build on the commit that introduces it.
 */
describe("nothing published can identify a creator", () => {
  const FORBIDDEN = ["handle", "username", "name", "followers", "url", "profile", "email", "transcript"];
  const ALLOWED = new Set(["handlehash", "transcripthash", "business", "conversiondef"]);

  function keysOf(schema: z.ZodTypeAny): string[] {
    const def: any = (schema as any)._def ?? {};
    if (def.type === "object" || def.typeName === "ZodObject") {
      return Object.keys((schema as any).shape ?? {});
    }
    const options: z.ZodTypeAny[] | undefined = def.options;
    if (options) return options.flatMap(keysOf);
    const inner = def.innerType ?? def.schema;
    return inner ? keysOf(inner) : [];
  }

  for (const [topic, schema] of Object.entries(PUBLISHED_SCHEMAS)) {
    it(`carries no identifying field on the ${topic} topic`, () => {
      const keys = keysOf(schema as z.ZodTypeAny);
      assert.ok(keys.length > 0, `walked ${topic} and found no keys, so this test proved nothing`);
      for (const key of keys) {
        const lowered = key.toLowerCase();
        if (ALLOWED.has(lowered)) continue;
        for (const bad of FORBIDDEN) {
          assert.ok(
            !lowered.includes(bad),
            `${topic}.${key} looks like it carries ${bad} into a permanent public record`,
          );
        }
      }
    });
  }

  it("covers every topic the agent writes to", () => {
    assert.equal(Object.keys(PUBLISHED_SCHEMAS).length, 4);
  });
});
