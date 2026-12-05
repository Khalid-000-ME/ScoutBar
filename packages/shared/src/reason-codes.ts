/**
 * Why the agent decided what it decided.
 *
 * Every decision - and there are far more declines than backings - is published
 * with one of these codes. The code is the part a machine reads and the part the
 * backtest is scored against; the free-text rationale beside it is the part a
 * person reads.
 *
 * Two of these matter more than the rest. `DECLINE_ALREADY_PRICED` and
 * `DECLINE_CEILING_LOW` are refusals of candidates who look *good* - someone
 * already growing fast, or someone who will certainly persist but will never get
 * bigger. An agent that only ever declines the obviously bad ones is a filter.
 * An agent that turns down the appealing ones is exercising judgment, and these
 * two codes are where that shows up in the log.
 */

export const BACK_CODES = [
  /** Evidenced persistence, and room left to grow into. */
  "BACK_SUSTAINED_RHYTHM",
  /** Small now, structurally capable of much more. */
  "BACK_UNDERPRICED_CEILING",
  /** The posting serves a real thing they already do: a shop, a repo, a newsletter. */
  "BACK_OFFPLATFORM_ANCHOR",
] as const;

export const DECLINE_CODES = [
  /** Intense recent activity, no sustained history behind it. */
  "DECLINE_BURST_ONLY",
  /** The growth is attributable to one large account boosting them once. */
  "DECLINE_BORROWED_AUDIENCE",
  /** The engagement is the same few accounts every time. A ceiling, not a base. */
  "DECLINE_CONCENTRATED",
  /** Followers climbing while engagement stays flat. */
  "DECLINE_BOUGHT_GROWTH",
  /** Chases whatever is trending. No durable subject to build an audience on. */
  "DECLINE_NO_SUBJECT",
  /** Will persist, will not grow. Persistence alone is not the thesis. */
  "DECLINE_CEILING_LOW",
  /** Already growing fast. The slot is not cheap any more. */
  "DECLINE_ALREADY_PRICED",
  /** A minor, a reposter, an existing note, or anything else policy rules out. */
  "DECLINE_INELIGIBLE",
  /** They asked to be backed. Sourcing is outbound only, and this is why. */
  "DECLINE_INBOUND",
] as const;

export const REASON_CODES = [...BACK_CODES, ...DECLINE_CODES] as const;

export type BackCode = (typeof BACK_CODES)[number];
export type DeclineCode = (typeof DECLINE_CODES)[number];
export type ReasonCode = (typeof REASON_CODES)[number];

export type Verdict = "back" | "decline";

/** Which verdict a code is allowed to carry. */
export function verdictFor(code: ReasonCode): Verdict {
  return (BACK_CODES as readonly string[]).includes(code) ? "back" : "decline";
}

/**
 * A decision that disagrees with its own reason code is a malformed decision,
 * not a judgment call to be rounded in either direction. The caller retries; it
 * never patches.
 */
export function assertDecisionConsistent(verdict: Verdict, code: ReasonCode): void {
  const expected = verdictFor(code);
  if (expected !== verdict) {
    throw new Error(`Verdict "${verdict}" cannot carry reason code ${code}, which means "${expected}".`);
  }
}

/**
 * Codes that make a candidate permanently ineligible rather than merely passed
 * over. A declined candidate can be reconsidered in a later sweep - the whole
 * point of `DECLINE_ALREADY_PRICED` is that it was a timing judgment. These two
 * are not about timing.
 */
const PERMANENT = new Set<ReasonCode>(["DECLINE_INELIGIBLE", "DECLINE_INBOUND"]);

export const isPermanentDecline = (code: ReasonCode): boolean => PERMANENT.has(code);

/** Plain-language labels, for the register and the backtest table. */
export const REASON_LABEL: Record<ReasonCode, string> = {
  BACK_SUSTAINED_RHYTHM: "Sustained rhythm",
  BACK_UNDERPRICED_CEILING: "Underpriced ceiling",
  BACK_OFFPLATFORM_ANCHOR: "Off-platform anchor",
  DECLINE_BURST_ONLY: "Burst, not a habit",
  DECLINE_BORROWED_AUDIENCE: "Borrowed audience",
  DECLINE_CONCENTRATED: "Concentrated engagement",
  DECLINE_BOUGHT_GROWTH: "Bought growth",
  DECLINE_NO_SUBJECT: "No durable subject",
  DECLINE_CEILING_LOW: "Low ceiling",
  DECLINE_ALREADY_PRICED: "Already priced",
  DECLINE_INELIGIBLE: "Ineligible",
  DECLINE_INBOUND: "Asked to be backed",
};
