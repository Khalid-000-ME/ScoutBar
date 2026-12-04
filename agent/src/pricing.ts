/**
 * Model prices, in USD per million tokens.
 *
 * These feed the cost side of the ledger, so they are kept here rather than
 * inlined at the call site: the ledger's credibility depends on the cost line
 * being a real number derived from real token counts, not an estimate.
 */
export interface ModelPricing {
  readonly input: number;
  readonly output: number;
  readonly cachedInput: number;
}

export const PRICING: Record<string, ModelPricing> = {
  "claude-opus-5-5": { input: 4.0, output: 20.0, cachedInput: 0.2 },
  "claude-sonnet-5-5": { input: 2.0, output: 10.0, cachedInput: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cachedInput: 0.01 },
};

/**
 * The judge model.
 *
 * Judgment quality is the product, so this is the top of the Opus line rather
 * than the cheapest model that returns valid JSON. The economics carry it
 * easily: one judgment costs about a cent against a fifty-cent stake, so the
 * break-even forfeit rate is near two percent.
 */
export const JUDGE_MODEL = "claude-opus-5-5";

/** The appeal is re-judged by the same model under a stricter instruction. */
export const APPEAL_MODEL = "claude-opus-5-5";

export function pricingFor(model: string): ModelPricing {
  const pricing = PRICING[model];
  if (!pricing) throw new Error(`No price on file for model ${model}. Add it before billing against it.`);
  return pricing;
}
