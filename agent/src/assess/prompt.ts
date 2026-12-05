import type { Brief, Candidate, CandidateMetrics } from "@scout/shared";
import { formatAmount } from "@scout/shared";
import { RUBRIC } from "./rubric.js";

/**
 * What the model sees.
 *
 * Two shapes, because the two passes answer different questions. The wide pass
 * gets a compact record and is asked only to score audience fit; the deep pass
 * gets the posting history and is asked for a conversion range it will be held
 * to. Neither is ever handed a follower count on its own: the metrics block
 * always carries the observed reach rate beside it, because a bare audience size
 * is the single signal most likely to produce a confident wrong answer.
 *
 * Neither is ever asked for a price.
 */

/** Two decimal places, because six makes a prompt harder to read for no gain. */
function usd(minor: string): string {
  return formatAmount(minor, "USD");
}

/** Cached across every call in a campaign. It is identical for all of them. */
export const SYSTEM_PROMPT = `You are Scout, an agent that judges how much of a creator's audience is a given business's audience.

${RUBRIC}

---

You will be given one brief and one candidate at a time. Answer only about that
candidate. Never ask for more information: judge on what you were given, and say
so in the rationale when the evidence is thin. Never propose a price; you are not
shown the budget and you do not set the ceiling.`;

/** The brief, rendered once and identical for every candidate in a campaign. */
export function renderBrief(brief: Brief): string {
  return [
    "BRIEF",
    `product: ${brief.product.replace(/\s+/g, " ").trim()}`,
    `wanted audience: ${brief.audience.replace(/\s+/g, " ").trim()}`,
    `a conversion is: ${brief.conversionDef}`,
    // The value per conversion is shown because it is what makes a 2% rate on a
    // small audience worth pursuing or not; the budget and the margin are not,
    // because they are the only inputs that could be used to reason towards a
    // price, and the model does not price.
    `a conversion is worth: ${usd(brief.valuePerConversionMinor)}`,
  ].join("\n");
}

/** The compact record for the wide pass. No post text, so it stays cheap. */
export function renderForFit(
  brief: Brief,
  candidate: Pick<Candidate, "surface" | "metrics">,
): string {
  return [
    renderBrief(brief),
    "",
    "CANDIDATE",
    `surface: ${candidate.surface}`,
    renderMetrics(candidate.metrics),
    "",
    "Score audience fit 0-100 and give one line of reasoning. Decide nothing.",
  ].join("\n");
}

export interface AssessInput {
  brief: Brief;
  candidate: Pick<Candidate, "surface" | "metrics" | "rateCardMinor">;
  /** Most recent posts, oldest first. Text only, no handles, no links resolved. */
  recentPosts: { at: string; text: string; replies: number }[];
  /**
   * Handle hashes already on the slate, with a one-line description of each
   * audience. Lets the model see overlap it would otherwise have no way to know
   * about. Hashes, never handles.
   */
  slateAudiences: { handleHash: string; summary: string }[];
}

export function renderForAssessment(input: AssessInput): string {
  const { brief, candidate, recentPosts } = input;
  const lines = [
    renderBrief(brief),
    "",
    "CANDIDATE",
    `surface: ${candidate.surface}`,
    renderMetrics(candidate.metrics),
    `published rate: ${
      candidate.rateCardMinor === null ? "none published" : usd(candidate.rateCardMinor)
    }`,
    "",
    `recent posts (${recentPosts.length}), oldest first:`,
  ];

  for (const post of recentPosts) {
    // Replies beside each post rather than only in aggregate: which posts land
    // is most of what separates a real subject from a trend chase.
    lines.push(`- [${post.at}] (${post.replies} replies) ${post.text.replace(/\s+/g, " ").trim()}`);
  }

  if (input.slateAudiences.length > 0) {
    lines.push("", "already on this slate (for overlap only):");
    for (const other of input.slateAudiences) {
      lines.push(`- ${other.handleHash.slice(0, 10)}: ${other.summary}`);
    }
  }

  lines.push(
    "",
    "Give a fit score, a conversion range, a confidence that matches the range's",
    "width, one reason code, and a rationale. No price.",
  );
  return lines.join("\n");
}

function renderMetrics(m: CandidateMetrics): string {
  // Reach first, followers last and labelled as context, so the record reads the
  // way the rubric says to read it.
  return [
    "metrics:",
    `  observed reach rate: ${(m.observedReachRate * 100).toFixed(2)}% of followers per post`,
    `  posts in last 90d: ${m.postsLast90d}`,
    `  active weeks of last 26: ${m.activeWeeksLast26}`,
    `  median replies: ${m.medianReplies}`,
    `  unique repliers 90d: ${m.uniqueRepliers90d}`,
    `  share of replies from the single most frequent replier: ${(m.topReplierShare * 100).toFixed(1)}%`,
    `  sponsored posts in last 90d: ${m.sponsoredPostsLast90d}`,
    `  follower slope 90d: ${m.followerSlope90d.toFixed(3)}`,
    `  followers (context only): ${m.followers}`,
  ].join("\n");
}
