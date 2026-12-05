import {
  ceilingFor,
  openAt,
  type Brief,
  type CandidateMetrics,
  type ConvRateEst,
} from "@scout/shared";

/**
 * The ceiling, for one candidate under one brief.
 *
 * A thin wrapper, deliberately. The arithmetic itself lives in `@scout/shared`
 * because the same numbers have to be computable by the server rendering a slate
 * and by anybody auditing a published assessment - not only by the agent that
 * produced it. A ceiling that only the agent can compute is a ceiling nobody can
 * check.
 *
 * This file's job is the mapping: which field of the brief and which field of the
 * metrics feeds which input. That is where a mistake would be silent, which is
 * why it is one function with one test rather than four call sites.
 */

export interface Priced {
  reachable: number;
  relevantAudience: number;
  conversions: { low: number; mid: number; high: number };
  maxValueMinor: bigint;
  /** The hard stop. Enforced in the governed Account and in `PromoDeal.approve`. */
  ceilingMinor: bigint;
  /** Where the first message names a number. Never above the ceiling. */
  openAtMinor: bigint;
}

export function priceFor(
  brief: Pick<Brief, "valuePerConversionMinor" | "targetMarginBps">,
  metrics: Pick<CandidateMetrics, "followers" | "observedReachRate">,
  fitScore: number,
  convRateEst: ConvRateEst,
  rateCardMinor: bigint | null,
): Priced {
  const c = ceilingFor({
    followers: metrics.followers,
    observedReachRate: metrics.observedReachRate,
    fitScore,
    convRateEst,
    valuePerConversionMinor: BigInt(brief.valuePerConversionMinor),
    targetMarginBps: brief.targetMarginBps,
  });

  return { ...c, openAtMinor: openAt(rateCardMinor, c.ceilingMinor) };
}
