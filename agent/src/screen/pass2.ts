import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  assertDecisionConsistent,
  decisionSchema,
  type Decision,
  type HandleHash,
} from "@scout/shared";
import { DEEP_MODEL, costOf } from "../pricing.js";
import { RUBRIC_HASH } from "./rubric.js";
import { SYSTEM_PROMPT, renderForPass2, type Pass2Input } from "./prompt.js";

/**
 * The deep pass: the only place a decision is made.
 *
 * Everything about this function is shaped by one constraint: its output
 * commits money to a stranger for up to two years, so it has to be either a
 * well-formed decision or a refusal. There is no third state where the caller
 * guesses.
 *
 * Two guards that are not belt-and-braces:
 *
 *   - The schema rejects a decline that carries an offer. Without it the model
 *     can express "not sure" as a smaller stream, which is exactly the failure
 *     the rubric is written to prevent - a thin case is a decline, and a
 *     portfolio of hedged half-bets is the worst version of this business.
 *   - A malformed decision is retried, never patched. Hand-repairing a decision
 *     means the published record says the agent decided something it did not.
 */

export interface Pass2Result {
  decision: Decision;
  cacheReads: number;
}

export interface Pass2Deps {
  client: Pick<Anthropic["beta"]["messages"], "parse">;
  now?: () => Date;
}

export const MAX_ATTEMPTS = 3;

export async function pass2(
  deps: Pass2Deps,
  handleHash: HandleHash,
  input: Pass2Input,
): Promise<Pass2Result> {
  // Both of these are decided here rather than being offered to the model,
  // because they are facts about our own records and our own sourcing rule, not
  // judgments. Spending Opus tokens to be told what we already know is waste,
  // and letting the model weigh an inbound request against a good posting
  // history is how the outbound-only rule quietly stops holding.
  if (input.alreadyNoted || input.inbound) {
    return {
      decision: {
        handleHash,
        verdict: "decline",
        reason: input.inbound ? "DECLINE_INBOUND" : "DECLINE_INELIGIBLE",
        persistence: 0,
        ceiling: 0,
        rationale: input.inbound
          ? "Scout approaches; it does not take applications. The moment there is a way in, the pool fills with people who know they will not grow."
          : "This candidate already holds a note. Never more than one per creator.",
        offerStreamMinor: "0",
        confidence: "high",
        decidedAt: (deps.now?.() ?? new Date()).toISOString(),
        model: "rule",
        rubricHash: RUBRIC_HASH,
        costUsd: "0.000000",
      },
      cacheReads: 0,
    };
  }

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    // The schema's cross-field rules - a decline carries no offer, a backing
    // carries a stream - are refinements, and refinements do not survive the
    // trip into JSON Schema. The model is told about them in the rubric and
    // checked against them here, which is why a parse failure has to be a retry
    // rather than a crash: it is an expected outcome, not an exceptional one.
    let message: Awaited<ReturnType<typeof deps.client.parse>>;
    try {
      message = await deps.client.parse({
        model: DEEP_MODEL,
        max_tokens: 2_000,
        thinking: { type: "adaptive" },
        system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: renderForPass2(input) }],
        output_config: { effort: "high", format: zodOutputFormat(decisionSchema) },
      });
    } catch (error) {
      lastError = error;
      continue;
    }

    const parsed = message.parsed_output;
    if (!parsed) {
      lastError = new Error("no parseable decision");
      continue;
    }

    try {
      assertDecisionConsistent(parsed.verdict, parsed.reason);
    } catch (error) {
      lastError = error;
      continue;
    }

    return {
      decision: {
        handleHash,
        verdict: parsed.verdict,
        reason: parsed.reason,
        persistence: parsed.persistence,
        ceiling: parsed.ceiling,
        rationale: parsed.rationale,
        offerStreamMinor: parsed.offer_stream_minor,
        confidence: parsed.confidence,
        decidedAt: (deps.now?.() ?? new Date()).toISOString(),
        model: DEEP_MODEL,
        rubricHash: RUBRIC_HASH,
        costUsd: costOf(DEEP_MODEL, message.usage),
      },
      cacheReads: message.usage.cache_read_input_tokens ?? 0,
    };
  }

  throw new Error(
    `Pass 2 produced no valid decision in ${MAX_ATTEMPTS} attempts: ${String(lastError)}. ` +
      `Not patched, because a repaired decision is a published claim the agent never made.`,
  );
}
