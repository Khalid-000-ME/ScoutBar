import { readFileSync } from "node:fs";
import { z } from "zod";
import type { Decision, HandleHash } from "@scout/shared";

/**
 * What actually happened.
 *
 * One record per candidate in the snapshot, collected now rather than then.
 * `stillActive` is the only field the thesis is scored on, because the thesis
 * is a claim about persistence and nothing else; `followers` and `medianReplies`
 * are here to size the misses, not to grade them.
 */

const outcomeSchema = z.object({
  handleHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  /** Posted at all in the last eight weeks. */
  stillActive: z.boolean(),
  followers: z.number().int().min(0),
  medianReplies: z.number().min(0),
  /** What a placement on this account would sell for today, minor units. */
  placementValueMinor: z.string().regex(/^\d+$/),
});

export const outcomesSchema = z.object({
  v: z.literal(1),
  /** Must match the snapshot this is being scored against. */
  snapshotAsOf: z.string(),
  collectedAt: z.string(),
  entries: z.array(outcomeSchema).min(1),
});

export type Outcomes = z.infer<typeof outcomesSchema>;
export type Outcome = z.infer<typeof outcomeSchema>;

export function loadOutcomes(file: string, snapshotAsOf: string): Outcomes {
  const outcomes = outcomesSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  if (outcomes.snapshotAsOf !== snapshotAsOf) {
    throw new Error(
      `These outcomes are for the ${outcomes.snapshotAsOf} pool, not the ${snapshotAsOf} one.`,
    );
  }
  return outcomes;
}

export interface Scored {
  handleHash: HandleHash;
  decision: Decision;
  outcome: Outcome;
  /** Backed and still going, or declined and gone. */
  correct: boolean;
}

export interface Report {
  asOf: string;
  decided: number;
  backed: number;
  declined: number;

  /** Of those backed, the share still active. The number the thesis lives on. */
  hitRate: number;
  /** Of those declined, the share that did in fact stop. */
  declineAccuracy: number;
  /** Still active across the whole pool. The bar the screener has to beat. */
  baseRate: number;

  /** What the stream would have cost before the lapses stopped it. */
  wouldHavePaidMinor: string;
  /** What the held placements would be worth today. */
  placementsWorthMinor: string;

  /** Backed, and stopped. The expensive mistakes. */
  worstCalls: Scored[];
  /** Declined, and became something. The ones that sting. */
  biggestMisses: Scored[];
}

/**
 * How much of the stream a backed creator would actually have drawn.
 *
 * Someone who quit draws until their first unattested window and no further,
 * which is the entire argument for the stream being a stop-loss rather than a
 * lump sum. Assuming a full year for everyone would overstate the cost of the
 * portfolio by roughly four times and would make the backtest useless for the
 * one thing it is meant to show.
 */
export const PERIODS_BEFORE_LAPSE = 1;
export const PERIODS_IF_STILL_ACTIVE = 12;

export function score(decisions: Decision[], outcomes: Outcomes): Report {
  const byHash = new Map(outcomes.entries.map((o) => [o.handleHash.toLowerCase(), o]));

  const scored: Scored[] = [];
  for (const decision of decisions) {
    const outcome = byHash.get(decision.handleHash.toLowerCase());
    // A decision with no outcome is dropped rather than counted as a hit or a
    // miss. Scoring it either way would be inventing a result.
    if (!outcome) continue;
    scored.push({
      handleHash: decision.handleHash,
      decision,
      outcome,
      correct: decision.verdict === "back" ? outcome.stillActive : !outcome.stillActive,
    });
  }

  const backed = scored.filter((s) => s.decision.verdict === "back");
  const declined = scored.filter((s) => s.decision.verdict === "decline");

  let paid = 0n;
  let worth = 0n;
  for (const s of backed) {
    const periods = BigInt(s.outcome.stillActive ? PERIODS_IF_STILL_ACTIVE : PERIODS_BEFORE_LAPSE);
    paid += BigInt(s.decision.offerStreamMinor) * periods;
    worth += BigInt(s.outcome.placementValueMinor);
  }

  const share = (n: number, d: number) => (d === 0 ? 0 : n / d);

  return {
    asOf: outcomes.snapshotAsOf,
    decided: scored.length,
    backed: backed.length,
    declined: declined.length,
    hitRate: share(backed.filter((s) => s.outcome.stillActive).length, backed.length),
    declineAccuracy: share(declined.filter((s) => !s.outcome.stillActive).length, declined.length),
    baseRate: share(scored.filter((s) => s.outcome.stillActive).length, scored.length),
    wouldHavePaidMinor: paid.toString(),
    placementsWorthMinor: worth.toString(),
    worstCalls: backed
      .filter((s) => !s.outcome.stillActive)
      .sort((a, b) => Number(BigInt(b.decision.offerStreamMinor) - BigInt(a.decision.offerStreamMinor)))
      .slice(0, 3),
    biggestMisses: declined
      .filter((s) => s.outcome.stillActive)
      .sort((a, b) => Number(BigInt(b.outcome.placementValueMinor) - BigInt(a.outcome.placementValueMinor)))
      .slice(0, 3),
  };
}
