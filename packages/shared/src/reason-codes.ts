/**
 * The closed vocabulary the agent is allowed to decide in.
 *
 * Every assessment the agent publishes carries exactly one of these codes. A
 * free-text rationale travels alongside it for a human to read, but the code is
 * the part that is counted, aggregated and tested against. Keeping the set
 * closed is what makes "it declined a 200,000-follower account because the
 * audience was wrong" a checkable statement rather than a story.
 */

/** Reasons to pursue a creator. Each implies a verdict of `pursue`. */
export const PURSUE_CODES = [
  /** The audience is genuinely the brief's audience, and enough of it. */
  "PURSUE_STRONG_FIT",
  /** Fit is ordinary but the rate card sits well below our ceiling. */
  "PURSUE_UNDERPRICED",
  /** A small audience that buys - the conversion estimate carries the deal. */
  "PURSUE_HIGH_INTENT",
] as const;

/** Reasons to decline. Each implies a verdict of `decline`. */
export const DECLINE_CODES = [
  /** Real audience, wrong one. The commonest honest decline. */
  "DECLINE_WRONG_AUDIENCE",
  /** Right audience, but it watches rather than buys. */
  "DECLINE_LOW_INTENT",
  /** Engagement does not look like it comes from people. */
  "DECLINE_INAUTHENTIC",
  /** The niche is already carrying this product; another post adds nothing. */
  "DECLINE_SATURATED",
  /** Promotes anything for anyone, so a post from them means nothing. */
  "DECLINE_SHILLS_EVERYTHING",
  /** Even the opening price we could justify is under their floor. */
  "DECLINE_OVER_CEILING",
  /** Audience substantially overlaps a creator already on the slate. */
  "DECLINE_OVERLAP",
  /** Rule, not judgement: excluded by the brief, a minor, or opted out. */
  "DECLINE_INELIGIBLE",
] as const;

export type PursueCode = (typeof PURSUE_CODES)[number];
export type DeclineCode = (typeof DECLINE_CODES)[number];
export type ReasonCode = PursueCode | DeclineCode;

export const REASON_CODES: readonly ReasonCode[] = [...PURSUE_CODES, ...DECLINE_CODES];

export type Verdict = "pursue" | "decline";

const PURSUE = new Set<string>(PURSUE_CODES);
const DECLINE = new Set<string>(DECLINE_CODES);

/** The verdict a code forces. There is no code that leaves the verdict open. */
export function verdictFor(reason: ReasonCode): Verdict {
  return PURSUE.has(reason) ? "pursue" : "decline";
}

/**
 * Codes that are decided by rule and not by the model.
 *
 * These are checked in code before any candidate reaches a prompt, so no amount
 * of evidence in a creator's favour can argue with them. A compromised prompt
 * cannot talk Scout into approaching an excluded handle.
 */
export const RULE_CODES: readonly DeclineCode[] = ["DECLINE_INELIGIBLE"];

/** A decline the floor book remembers permanently; the handle is never approached again. */
export function isPermanentDecline(reason: ReasonCode): boolean {
  return reason === "DECLINE_INELIGIBLE";
}

export function isReasonCode(value: string): value is ReasonCode {
  return PURSUE.has(value) || DECLINE.has(value);
}

/**
 * Throws when a decision contradicts itself.
 *
 * The model returns the verdict and the code separately, which means it can
 * return a mismatched pair. Rather than quietly trusting one field over the
 * other, every decision goes through here and a contradiction is a parse
 * failure that gets retried.
 */
export function assertDecisionConsistent(d: { verdict: string; reason: string }): void {
  if (!isReasonCode(d.reason)) {
    throw new Error(`unknown reason code: ${d.reason}`);
  }
  const expected = verdictFor(d.reason);
  if (d.verdict !== expected) {
    throw new Error(`verdict ${d.verdict} contradicts reason ${d.reason} (expected ${expected})`);
  }
}

/** Human-facing labels. The slate shows these; HCS carries the code. */
export const REASON_LABEL: Record<ReasonCode, string> = {
  PURSUE_STRONG_FIT: "Audience is the brief's audience",
  PURSUE_UNDERPRICED: "Priced below what the deal can bear",
  PURSUE_HIGH_INTENT: "Small, but it buys",
  DECLINE_WRONG_AUDIENCE: "Wrong audience for this product",
  DECLINE_LOW_INTENT: "Watches, doesn't buy",
  DECLINE_INAUTHENTIC: "Engagement doesn't look human",
  DECLINE_SATURATED: "Niche already saturated with this product",
  DECLINE_SHILLS_EVERYTHING: "Promotes anything, so a post means nothing",
  DECLINE_OVER_CEILING: "Their floor is above our ceiling",
  DECLINE_OVERLAP: "Overlaps a creator already on the slate",
  DECLINE_INELIGIBLE: "Ineligible by rule",
};
