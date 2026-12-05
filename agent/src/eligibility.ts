import type { Brief, Candidate, DeclineCode } from "@scout/shared";

/**
 * Rules, not judgements.
 *
 * Everything here is checked before a candidate reaches a prompt, which means no
 * amount of evidence in a creator's favour can argue with it. That is the point:
 * a model that could weigh "but their audience is perfect" against "the business
 * asked us not to contact them" would eventually do it, and the exclusion list a
 * business gives us is not a preference we are balancing.
 *
 * Each rule returns the reason it fired, so the decline record says which rule
 * rather than only that one did.
 */

export interface EligibilityContext {
  brief: Brief;
  candidate: Pick<Candidate, "handle" | "handleHash" | "metrics">;
  /** Hashes the agent has permanently stopped approaching: a no, or an opt-out. */
  optedOut: ReadonlySet<string>;
  /** Hashes already quoted on this brief. One deal per creator per brief. */
  alreadyQuoted: ReadonlySet<string>;
  /** True when the creator contacted us. Sourcing is outbound only. */
  inbound: boolean;
}

export interface Ineligible {
  reason: DeclineCode;
  rationale: string;
}

/** Normalised for comparison: handles are case-insensitive and often decorated. */
export function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@+/, "").toLowerCase();
}

/**
 * The smallest audience worth a negotiation.
 *
 * Not a quality judgement - plenty of 200-follower accounts convert well. It is
 * that the fixed cost of a negotiation (tokens, a human reading one more slate
 * row, a creator's time) is real, and below this the arithmetic cannot clear it
 * at any price.
 */
export const MIN_FOLLOWERS = 300;

export function ineligible(ctx: EligibilityContext): Ineligible | null {
  const { brief, candidate } = ctx;

  if (ctx.inbound) {
    return {
      reason: "DECLINE_INELIGIBLE",
      rationale:
        "Scout approaches creators; it does not take applications. Inbound sourcing fills the pool with whoever is most motivated to be chosen, which is the opposite of the signal we need.",
    };
  }

  const handle = normalizeHandle(candidate.handle);
  const excluded = new Set(brief.excludeHandles.map(normalizeHandle));
  if (excluded.has(handle)) {
    return {
      reason: "DECLINE_INELIGIBLE",
      rationale: "Excluded by the brief. Not a judgement we are entitled to revisit.",
    };
  }

  if (ctx.optedOut.has(candidate.handleHash)) {
    return {
      reason: "DECLINE_INELIGIBLE",
      rationale:
        "This creator has refused or opted out. A no is permanent and is never re-approached, on this brief or any later one.",
    };
  }

  if (ctx.alreadyQuoted.has(candidate.handleHash)) {
    return {
      reason: "DECLINE_INELIGIBLE",
      rationale: "Already quoted on this brief. One deal per creator per brief.",
    };
  }

  if (candidate.metrics.followers < MIN_FOLLOWERS) {
    return {
      reason: "DECLINE_INELIGIBLE",
      rationale: `Below the minimum audience of ${MIN_FOLLOWERS}, where the fixed cost of a negotiation cannot be cleared at any price.`,
    };
  }

  return null;
}
