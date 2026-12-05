import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  assertDecisionConsistent,
  assessmentSchema,
  type Assessment,
  type Brief,
  type HandleHash,
} from "@scout/shared";
import { DEEP_MODEL, costOf } from "../pricing.js";
import { ineligible, type EligibilityContext } from "../eligibility.js";
import { priceFor } from "../price/ceiling.js";
import { RUBRIC_HASH } from "./rubric.js";
import { SYSTEM_PROMPT, renderForAssessment, type AssessInput } from "./prompt.js";

/**
 * The deep pass: the only place an assessment is made.
 *
 * Everything about this function is shaped by one constraint: its output sets
 * the ceiling that the escrow contract will enforce, so it has to be either a
 * well-formed judgement or a refusal. There is no third state where the caller
 * guesses.
 *
 * Three guards that are not belt-and-braces:
 *
 *   - **Eligibility is checked before the model is called.** The exclusion list,
 *     the opt-out list and the outbound-only rule are facts about our own
 *     records, not judgements. Letting a model weigh "their audience is perfect"
 *     against "the business asked us not to contact them" is how that rule
 *     quietly stops holding.
 *   - **The model never returns a price.** It returns a fit score and a
 *     conversion range; the ceiling is arithmetic over those, computed here. A
 *     model that proposed prices could be argued into a higher one, and the one
 *     claim this product makes is that it cannot be.
 *   - **A malformed assessment is retried, never patched.** Hand-repairing one
 *     means the published record says the agent judged something it did not, and
 *     the record is the only reason the projection is worth reading.
 */

export interface AssessResult {
  assessment: Assessment;
  cacheReads: number;
}

export interface AssessDeps {
  client: Pick<Anthropic["beta"]["messages"], "parse">;
  now?: () => Date;
}

export const MAX_ATTEMPTS = 3;

export async function assess(
  deps: AssessDeps,
  brief: Brief,
  handleHash: HandleHash,
  input: AssessInput,
  eligibility: Omit<EligibilityContext, "brief">,
): Promise<AssessResult> {
  const now = () => (deps.now?.() ?? new Date()).toISOString();
  const metrics = input.candidate.metrics;

  const blocked = ineligible({ brief, ...eligibility });
  if (blocked) {
    return {
      assessment: {
        briefId: brief.id,
        handleHash,
        fitScore: 0,
        reachRate: metrics.observedReachRate,
        relevantAudience: 0,
        convRateEst: { low: 0, mid: 0, high: 0 },
        confidence: "high",
        ceilingMinor: "0",
        openAtMinor: "0",
        rationale: blocked.rationale,
        verdict: "decline",
        reason: blocked.reason,
        decidedAt: now(),
        // "rule" rather than a model name, so a reader can tell at a glance which
        // declines were judged and which were simply not ours to make.
        model: "rule",
        rubricHash: RUBRIC_HASH,
        costUsd: "0.000000",
      },
      cacheReads: 0,
    };
  }

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    // The schema's cross-field rules - a pursue carries a PURSUE_* code, a high
    // confidence carries a narrow range - are refinements, and refinements do not
    // survive the trip into JSON Schema. The model is told about them in the
    // rubric and checked against them here, which is why a parse failure has to
    // be a retry rather than a crash: it is an expected outcome, not an
    // exceptional one.
    let message: Awaited<ReturnType<typeof deps.client.parse>>;
    try {
      message = await deps.client.parse({
        model: DEEP_MODEL,
        max_tokens: 2_000,
        thinking: { type: "adaptive" },
        system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: renderForAssessment(input) }],
        output_config: { effort: "high", format: zodOutputFormat(assessmentSchema) },
      });
    } catch (error) {
      lastError = error;
      continue;
    }

    const parsed = message.parsed_output;
    if (!parsed) {
      lastError = new Error("no parseable assessment");
      continue;
    }

    try {
      assertDecisionConsistent(parsed);
    } catch (error) {
      lastError = error;
      continue;
    }

    const priced = priceFor(
      brief,
      metrics,
      parsed.fit_score,
      parsed.conv_rate_est,
      input.candidate.rateCardMinor === null ? null : BigInt(input.candidate.rateCardMinor),
    );

    // A pursue whose ceiling cannot clear the creator's published rate is not a
    // pursue, whatever the model said. This is the arithmetic overruling the
    // judgement, which is the correct direction: the model is good at reading an
    // audience and has no standing at all on whether a number is affordable.
    const overCeiling =
      input.candidate.rateCardMinor !== null &&
      BigInt(input.candidate.rateCardMinor) > priced.ceilingMinor;

    const verdict = parsed.verdict === "pursue" && overCeiling ? "decline" : parsed.verdict;
    const reason =
      parsed.verdict === "pursue" && overCeiling ? ("DECLINE_OVER_CEILING" as const) : parsed.reason;

    return {
      assessment: {
        briefId: brief.id,
        handleHash,
        fitScore: parsed.fit_score,
        reachRate: metrics.observedReachRate,
        relevantAudience: priced.relevantAudience,
        convRateEst: parsed.conv_rate_est,
        confidence: parsed.confidence,
        ceilingMinor: priced.ceilingMinor.toString(),
        openAtMinor: verdict === "decline" ? "0" : priced.openAtMinor.toString(),
        rationale: parsed.rationale,
        verdict,
        reason,
        decidedAt: now(),
        model: DEEP_MODEL,
        rubricHash: RUBRIC_HASH,
        costUsd: costOf(DEEP_MODEL, message.usage),
      },
      cacheReads: message.usage.cache_read_input_tokens ?? 0,
    };
  }

  throw new Error(
    `The deep pass produced no valid assessment in ${MAX_ATTEMPTS} attempts: ${String(lastError)}. ` +
      `Not patched, because a repaired assessment is a published claim the agent never made.`,
  );
}
