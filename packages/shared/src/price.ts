/**
 * The walk-away price engine.
 *
 * This is the product. Everything else - discovery, negotiation, escrow - is
 * plumbing around the question this file answers: what is the most we can pay
 * this creator before the deal stops making money?
 *
 *     reachable       = followers x observedReachRate
 *     relevant        = reachable x fitFraction          // judged, not counted
 *     conversionsEst  = relevant x convRate              // judged, with a range
 *     maxValue        = conversionsEst x valuePerConversion
 *     ceiling         = maxValue x (1 - targetMargin)
 *     openAt          = min(rateCard, ceiling) x openFactor
 *
 * Two rules, and they are not negotiable:
 *
 *  1. `ceiling` is a hard stop, enforced in the governed Account and in
 *     `PromoDeal.approve`, not a guideline the agent can be argued out of.
 *  2. `convRate` must carry an explicit range and a confidence, and both are
 *     shown to the business. A point estimate here would be a lie with a
 *     decimal place on it.
 *
 * Money is in minor units (USDC cents) as bigint throughout. Floating point
 * appears only in the audience and rate inputs, which are genuinely estimates;
 * it never touches a figure that becomes a price.
 */

import type { ConvRateEst } from "./types.js";

const BPS = 10_000n;

export interface CeilingInput {
  followers: number;
  /** 0..1+. Observed, not assumed. */
  observedReachRate: number;
  /** 0..100, as the model scores it. */
  fitScore: number;
  convRateEst: ConvRateEst;
  /** Minor units. */
  valuePerConversionMinor: bigint;
  /** Basis points of margin the business keeps. 6000 = 60%. */
  targetMarginBps: number;
}

export interface Ceiling {
  reachable: number;
  relevantAudience: number;
  /** At the low, mid and high conversion estimates. */
  conversions: { low: number; mid: number; high: number };
  /** Gross value of the mid estimate, minor units. */
  maxValueMinor: bigint;
  /** The hard stop, minor units. */
  ceilingMinor: bigint;
}

function assertRate(name: string, v: number, max = 1): void {
  if (!Number.isFinite(v) || v < 0 || v > max) {
    throw new Error(`${name} must be a finite number in [0, ${max}], got ${v}`);
  }
}

/**
 * The ceiling, from the brief and one candidate's observed numbers.
 *
 * Conversions are floored, not rounded: a projection that rounds up is a
 * projection that overpays, and the whole point of the ceiling is that it is the
 * side of the estimate we are willing to be wrong on.
 */
export function ceilingFor(input: CeilingInput): Ceiling {
  const { followers, observedReachRate, fitScore, convRateEst, targetMarginBps } = input;

  if (!Number.isInteger(followers) || followers < 0) {
    throw new Error(`followers must be a non-negative integer, got ${followers}`);
  }
  assertRate("observedReachRate", observedReachRate, 10);
  assertRate("fitScore", fitScore, 100);
  assertRate("convRateEst.low", convRateEst.low);
  assertRate("convRateEst.mid", convRateEst.mid);
  assertRate("convRateEst.high", convRateEst.high);
  if (!(convRateEst.low <= convRateEst.mid && convRateEst.mid <= convRateEst.high)) {
    throw new Error("convRateEst must satisfy low <= mid <= high");
  }
  if (!Number.isInteger(targetMarginBps) || targetMarginBps < 0 || targetMarginBps >= 10_000) {
    throw new Error(`targetMarginBps must be an integer in [0, 10000), got ${targetMarginBps}`);
  }
  if (input.valuePerConversionMinor < 0n) {
    throw new Error("valuePerConversionMinor must not be negative");
  }

  const reachable = followers * observedReachRate;
  const relevantAudience = reachable * (fitScore / 100);

  const conversions = {
    low: Math.floor(relevantAudience * convRateEst.low),
    mid: Math.floor(relevantAudience * convRateEst.mid),
    high: Math.floor(relevantAudience * convRateEst.high),
  };

  const maxValueMinor = BigInt(conversions.mid) * input.valuePerConversionMinor;
  const ceilingMinor = (maxValueMinor * (BPS - BigInt(targetMarginBps))) / BPS;

  return { reachable, relevantAudience, conversions, maxValueMinor, ceilingMinor };
}

/** How far below the lower of the rate card and the ceiling the agent opens. */
export const DEFAULT_OPEN_FACTOR_BPS = 6_000;

/**
 * The opening offer.
 *
 * Capped by the ceiling even when the rate card is higher, so an opening message
 * can never name a figure the deal cannot bear. Opening at the ceiling would
 * leave nowhere to concede to; opening below the rate card when the rate card is
 * already under the ceiling is how the floor book gets built.
 */
export function openAt(
  rateCardMinor: bigint | null,
  ceilingMinor: bigint,
  openFactorBps = DEFAULT_OPEN_FACTOR_BPS,
): bigint {
  if (!Number.isInteger(openFactorBps) || openFactorBps <= 0 || openFactorBps > 10_000) {
    throw new Error(`openFactorBps must be an integer in (0, 10000], got ${openFactorBps}`);
  }
  const base =
    rateCardMinor !== null && rateCardMinor < ceilingMinor ? rateCardMinor : ceilingMinor;
  return (base * BigInt(openFactorBps)) / BPS;
}

/**
 * Cost per conversion, minor units, at the mid estimate.
 *
 * The headline number on the slate, and the one sentence of this product that a
 * business already knows how to act on. Returns null rather than Infinity when
 * the projection is zero conversions, because a row that cannot state a cost per
 * conversion should say so rather than print a symbol.
 */
export function costPerConversionMinor(priceMinor: bigint, conversions: number): bigint | null {
  if (conversions <= 0) return null;
  return priceMinor / BigInt(conversions);
}

/** Scout's cut of an approved deal. Published, and never a markup on the creator's fee. */
export function commissionMinor(priceMinor: bigint, feeBps: number): bigint {
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10_000) {
    throw new Error(`feeBps must be an integer in [0, 10000], got ${feeBps}`);
  }
  return (priceMinor * BigInt(feeBps)) / BPS;
}
