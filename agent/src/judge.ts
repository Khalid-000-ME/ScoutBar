import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  assertVerdictConsistent,
  usdFromTokens,
  verdictSchema,
  type AgentReasonCode,
  type Verdict,
} from "@pail/shared";
import { JUDGE_MODEL, pricingFor } from "./pricing.js";
import { renderMessage, SYSTEM_PROMPT, type JudgeableMessage } from "./prompt.js";

/**
 * The gatekeeper's single judgment call.
 *
 * Everything here is shaped by one constraint: the output of this function moves
 * somebody's money, so it has to be either a well-formed verdict or an explicit
 * refusal. There is no third state where the caller has to guess.
 */

export interface JudgeResult {
  kind: "verdict";
  verdict: Verdict;
  reasonCode: AgentReasonCode;
  reasonText: string;
  confidence: number;
  model: string;
  /** USD in minor units (6dp), for the ledger's cost line. */
  costMinor: bigint;
  usage: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens: number;
    cacheCreationTokens: number;
  };
}

/**
 * The agent was asked and declined to answer.
 *
 * This is a real outcome, not an error to swallow. It gets published to the
 * verdict log like any other, the deposit is left alone, and the SLA refunds the
 * sender automatically. Being able to prove "this agent was asked and said no,
 * at this consensus timestamp" is the auditability claim; exchanges log their
 * trades, and nobody logs the quotes that were never given.
 */
export interface JudgeRefusal {
  kind: "refusal";
  category: string | null;
  explanation: string | null;
  model: string;
  costMinor: bigint;
}

export type JudgeOutcome = JudgeResult | JudgeRefusal;

export interface JudgeOptions {
  /** Rendered group or inbox policy. Stable per group, so it is cached. */
  policyBlock: string;
  message: JudgeableMessage;
  client?: Anthropic;
  model?: string;
  /**
   * Raised bar for self-regulation. When the agent's rolling refund rate has
   * fallen below its floor it only forfeits on the two strongest codes, and
   * only at high confidence. See selfreg.ts.
   */
  strictMode?: boolean;
}

/**
 * `stop_details` carries the refusal category, but it is not in this SDK
 * release's response type yet. It is read through a narrow structural check
 * rather than a blanket cast, so that the code keeps working when the field
 * lands in the types and never throws if it is absent.
 */
function readStopDetails(response: unknown): { category: string | null; explanation: string | null } {
  const details = (response as { stop_details?: unknown }).stop_details;
  if (!details || typeof details !== "object") return { category: null, explanation: null };
  const record = details as Record<string, unknown>;
  return {
    category: typeof record.category === "string" ? record.category : null,
    explanation: typeof record.explanation === "string" ? record.explanation : null,
  };
}

const STRICT_MODE_CODES: readonly AgentReasonCode[] = ["DECEPTIVE", "MASS_TEMPLATED", "IMPERSONATION"];
const STRICT_MODE_MIN_CONFIDENCE = 0.9;

export async function judge(options: JudgeOptions): Promise<JudgeOutcome> {
  const client = options.client ?? new Anthropic();
  const model = options.model ?? JUDGE_MODEL;

  const response = await client.beta.messages.parse({
    model,
    max_tokens: 4096,
    // Adaptive thinking: no budget_tokens, which this model rejects. Judging a
    // borderline message is exactly the case where letting the model think as
    // much as it needs is worth a fraction of a cent.
    thinking: { type: "adaptive" },
    output_config: {
      // Opus 5.5 defaults to medium effort. Judgment is the product, so it is
      // set explicitly rather than inherited.
      effort: "high",
      format: zodOutputFormat(verdictSchema),
    },
    system: [
      // Two stable blocks before the breakpoint, so the only thing that changes
      // between messages in the same group is the body. Assert on
      // cache_read_input_tokens in the integration test, not on good intentions.
      { type: "text", text: SYSTEM_PROMPT },
      { type: "text", text: options.policyBlock, cache_control: { type: "ephemeral" } },
    ],
    messages: [{ role: "user", content: renderMessage(options.message) }],
  });

  const usage = {
    inputTokens: response.usage.input_tokens ?? 0,
    outputTokens: response.usage.output_tokens ?? 0,
    cachedInputTokens: response.usage.cache_read_input_tokens ?? 0,
    cacheCreationTokens: response.usage.cache_creation_input_tokens ?? 0,
  };

  const pricing = pricingFor(model);
  // Cache reads are billed separately from fresh input, so the two are passed
  // in separately; counting a cached token at the full rate would overstate the
  // agent's own costs and understate the margin the ledger is claiming.
  const costMinor = usdFromTokens(
    usage.inputTokens + usage.cachedInputTokens,
    usage.outputTokens,
    usage.cachedInputTokens,
    pricing,
  );

  if (response.stop_reason === "refusal") {
    const details = readStopDetails(response);
    return {
      kind: "refusal",
      category: details.category,
      explanation: details.explanation,
      model,
      costMinor,
    };
  }

  if (response.stop_reason === "max_tokens" || response.stop_reason === "model_context_window_exceeded") {
    // A truncated judgment is not a judgment. Declining is the safe direction,
    // because the SLA then returns the sender's deposit.
    return {
      kind: "refusal",
      category: response.stop_reason,
      explanation: "The judgment did not complete.",
      model,
      costMinor,
    };
  }

  const parsed = response.parsed_output;
  if (!parsed) {
    // Structured output came back unparseable. Treated as a refusal rather than
    // guessed at: the SLA then refunds the sender, which is the safe direction.
    return {
      kind: "refusal",
      category: "unparseable_output",
      explanation: `stop_reason=${response.stop_reason}`,
      model,
      costMinor,
    };
  }

  // The verdict and the reason code have to agree. A "forfeit" carrying
  // ON_TOPIC_GENUINE is a malformed judgment, and settling on it would take
  // money on the strength of a contradiction.
  assertVerdictConsistent(parsed.verdict, parsed.reason_code);

  let verdict: Verdict = parsed.verdict;
  let reasonCode: AgentReasonCode = parsed.reason_code;
  let reasonText = parsed.reason_text;

  if (
    options.strictMode &&
    verdict === "forfeit" &&
    (!STRICT_MODE_CODES.includes(reasonCode) || parsed.confidence < STRICT_MODE_MIN_CONFIDENCE)
  ) {
    // The agent has been keeping too much lately, so it overrides itself
    // downward. A greedy gatekeeper destroys the value of the inbox it guards,
    // and this is the mechanism that stops it rather than a promise not to.
    verdict = "refund";
    reasonCode = "ON_TOPIC_UNCERTAIN";
    reasonText = "Refunded. This group's gate is holding itself to a higher bar than usual right now.";
  }

  return {
    kind: "verdict",
    verdict,
    reasonCode,
    reasonText,
    confidence: parsed.confidence,
    model,
    costMinor,
    usage,
  };
}
