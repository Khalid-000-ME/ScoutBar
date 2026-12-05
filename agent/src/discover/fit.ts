import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { fitSchema, type Brief, type Candidate, type FitScore } from "@scout/shared";
import { WIDE_MODEL, costOf } from "../pricing.js";
import { SYSTEM_PROMPT, renderForFit } from "../assess/prompt.js";

/**
 * The wide pass.
 *
 * Several thousand candidates, a cheap model, a compact record, and no decision
 * at the end of it - one score and a line. Splitting the screen in two is what
 * makes discovery affordable: running the deep model over the whole pool would
 * cost more than the campaign earns, and most of the pool is obviously wrong for
 * the brief to anything that can read.
 *
 * The system prompt carries the entire rubric and is identical across every call
 * in a campaign, so it is cached. That cache is the single biggest cost lever in
 * this build - it is the difference between ~$16 and ~$200 for a pool sweep - and
 * `cacheReads` is returned so a run can assert it is actually engaging rather
 * than hoping.
 */

export interface FitResult {
  score: FitScore;
  cacheReads: number;
}

export interface FitDeps {
  client: Pick<Anthropic["beta"]["messages"], "parse">;
}

export async function fitScore(
  deps: FitDeps,
  brief: Brief,
  candidate: Pick<Candidate, "surface" | "metrics">,
): Promise<FitResult> {
  const message = await deps.client.parse({
    model: WIDE_MODEL,
    max_tokens: 400,
    system: [
      {
        type: "text",
        text: SYSTEM_PROMPT,
        // Identical for every candidate in the campaign.
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [{ role: "user", content: renderForFit(brief, candidate) }],
    output_config: { format: zodOutputFormat(fitSchema) },
  });

  const parsed = message.parsed_output;
  if (!parsed) {
    throw new Error("The wide pass returned no parseable score.");
  }

  return {
    score: {
      fit: parsed.fit,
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
 * Fit is the only gate, and the ranking is by fit alone. Deliberately not by
 * reach or by followers: sorting a shortlist by audience size is how a tool that
 * claims to judge fit quietly becomes a tool that ranks by size with a fit
 * column beside it.
 */
export interface ShortlistOptions {
  minFit: number;
  take: number;
}

export const DEFAULT_SHORTLIST: ShortlistOptions = { minFit: 55, take: 60 };

export function shortlist<T extends { fit: FitScore | null }>(
  candidates: readonly T[],
  options: ShortlistOptions = DEFAULT_SHORTLIST,
): T[] {
  return candidates
    .filter((c): c is T & { fit: FitScore } => c.fit !== null)
    .filter((c) => c.fit.fit >= options.minFit)
    .sort((a, b) => b.fit.fit - a.fit.fit)
    .slice(0, options.take);
}
