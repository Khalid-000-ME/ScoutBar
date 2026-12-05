import type { Candidate, CandidateMetrics } from "@scout/shared";
import { RUBRIC } from "./rubric.js";

/**
 * What the model sees.
 *
 * Two shapes, because the two passes are answering different questions. Pass 1
 * gets a compact record and is asked only to score; pass 2 gets the history and
 * is asked to decide. Neither is ever handed a follower count on its own - the
 * metrics block always carries the series beside it, because a bare audience
 * size is the single signal most likely to produce a confident wrong answer.
 */

/** Cached across every call in a sweep. It is identical for all of them. */
export const SYSTEM_PROMPT = `You are Scout, an agent that decides whether to back very small creators.

${RUBRIC}

---

You will be given one candidate at a time. Answer only about that candidate.
Never ask for more information: decide on what you were given, and say so in the
rationale if the evidence is thin. Thin evidence is a decline.`;

/** The compact record for the wide pass. No post text, so it stays cheap. */
export function renderForPass1(candidate: Pick<Candidate, "surface" | "metrics" | "firstSeenAt">): string {
  const m = candidate.metrics;
  return [
    `surface: ${candidate.surface}`,
    `first seen: ${candidate.firstSeenAt}`,
    renderMetrics(m),
    "",
    "Score persistence and ceiling, 0-100, and give one line of reasoning. Do not decide anything.",
  ].join("\n");
}

export interface Pass2Input {
  candidate: Pick<Candidate, "surface" | "metrics" | "firstSeenAt">;
  /** Most recent posts, oldest first. Text only, no handles, no links resolved. */
  recentPosts: { at: string; text: string; replies: number }[];
  /** Whether this candidate already holds a note anywhere. Hard ineligibility. */
  alreadyNoted: boolean;
  /** Set when the candidate asked to be backed. Sourcing is outbound only. */
  inbound: boolean;
  /** The standard stream, so the model is pricing against one number, not inventing one. */
  standardStreamMinor: string;
}

export function renderForPass2(input: Pass2Input): string {
  const { candidate, recentPosts } = input;
  const lines = [
    `surface: ${candidate.surface}`,
    `first seen: ${candidate.firstSeenAt}`,
    renderMetrics(candidate.metrics),
    "",
    `already holds a note: ${input.alreadyNoted ? "yes" : "no"}`,
    `asked to be backed: ${input.inbound ? "yes" : "no"}`,
    `standard stream, minor units: ${input.standardStreamMinor}`,
    "",
    `recent posts (${recentPosts.length}), oldest first:`,
  ];

  for (const post of recentPosts) {
    // Replies beside each post rather than only in aggregate: the shape of
    // which posts land is most of what separates a subject from a trend chase.
    lines.push(`- [${post.at}] (${post.replies} replies) ${post.text.replace(/\s+/g, " ").trim()}`);
  }

  lines.push(
    "",
    "Decide. If you back them, the stream is the standard amount unless the case for a",
    "different one is specific. If the case is thin, decline - a thin case is never a",
    "smaller offer.",
  );
  return lines.join("\n");
}

function renderMetrics(m: CandidateMetrics): string {
  // Followers last and labelled as context, so it reads as the least important
  // line rather than the headline.
  return [
    "metrics:",
    `  active weeks of last 26: ${m.activeWeeksLast26}`,
    `  posts in last 90d: ${m.postsLast90d}`,
    `  median replies: ${m.medianReplies}`,
    `  unique repliers 90d: ${m.uniqueRepliers90d}`,
    `  share of replies from the single most frequent replier: ${(m.topReplierShare * 100).toFixed(1)}%`,
    `  follower slope 90d: ${m.followerSlope90d.toFixed(3)}`,
    `  engagement slope 90d: ${m.engagementSlope90d.toFixed(3)}`,
    `  followers (context only): ${m.followers}`,
  ].join("\n");
}
