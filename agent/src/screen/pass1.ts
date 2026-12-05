import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { pass1Schema, type Candidate, type Pass1Score } from "@scout/shared";
import { WIDE_MODEL, costOf } from "../pricing.js";
import { SYSTEM_PROMPT, renderForPass1 } from "./prompt.js";

/**
 * The wide pass.
 *
 * Ten thousand candidates, a cheap model, a compact record, and no decision at
 * the end of it - only two scores and a line. Splitting the screen in two is
 * what makes the sweep affordable: running the deep model over the whole pool
 * would cost more than the notes it opens, and most of the pool is obviously
 * not a candidate to anything that can read.
 *
 * The system prompt carries the entire rubric and is identical across every
 * call in a sweep, so it is cached. That cache is the single biggest cost lever
 * in this build, and `cacheReads` is returned so a sweep can assert it is
 * actually engaging rather than hoping.
 */

export interface Pass1Result {
  score: Pass1Score;
  cacheReads: number;
}

export interface Pass1Deps {
  client: Pick<Anthropic["beta"]["messages"], "parse">;
}

export async function pass1(
  deps: Pass1Deps,
  candidate: Pick<Candidate, "surface" | "metrics" | "firstSeenAt">,
): Promise<Pass1Result> {
  const message = await deps.client.parse({
    model: WIDE_MODEL,
    max_tokens: 400,
    system: [
      {
        type: "text",
        text: SYSTEM_PROMPT,
        // Identical for every candidate in the sweep.
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [{ role: "user", content: renderForPass1(candidate) }],
    output_config: { format: zodOutputFormat(pass1Schema) },
  });

  const parsed = message.parsed_output;
  if (!parsed) {
    throw new Error("Pass 1 returned no parseable score.");
  }

  return {
    score: {
      persistence: parsed.persistence,
      ceiling: parsed.ceiling,
      reason: parsed.reason,
      model: WIDE_MODEL,
      costUsd: costOf(WIDE_MODEL, message.usage),
    },
    cacheReads: message.usage.cache_read_input_tokens ?? 0,
  };
}

/**
 * Who survives the wide pass.
 *
 * Both scores have to clear, and the ranking is by persistence. A candidate
 * with a huge ceiling and no evidence of staying is exactly the bet this
 * portfolio cannot afford to make often, so ceiling never rescues a low
 * persistence score.
 */
export interface ShortlistOptions {
  minPersistence: number;
  minCeiling: number;
  take: number;
}

export const DEFAULT_SHORTLIST: ShortlistOptions = {
  minPersistence: 55,
  minCeiling: 45,
  take: 500,
};

export function shortlist<T extends { pass1: Pass1Score | null }>(
  candidates: T[],
  options: ShortlistOptions = DEFAULT_SHORTLIST,
): T[] {
  return candidates
    .filter((c) => c.pass1 !== null)
    .filter((c) => (c.pass1 as Pass1Score).persistence >= options.minPersistence)
    .filter((c) => (c.pass1 as Pass1Score).ceiling >= options.minCeiling)
    .sort((a, b) => (b.pass1 as Pass1Score).persistence - (a.pass1 as Pass1Score).persistence)
    .slice(0, options.take);
}
