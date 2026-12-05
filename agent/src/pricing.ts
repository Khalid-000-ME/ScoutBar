/**
 * What a call actually cost.
 *
 * Priced from the token counts the API reports, never estimated from the input
 * length. The ledger is the thing this project is judged on, so a cost line
 * that was guessed is worse than no cost line.
 */

export const DEEP_MODEL = "claude-opus-5-5";

/** The wide pass runs on the cheap model, which is what makes 10,000 affordable. */
export const WIDE_MODEL = "claude-haiku-5-5";

interface Pricing {
  /** USD per million tokens. */
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

const PRICES: Record<string, Pricing> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.4 },
  "claude-haiku-5-5": { input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1 },
};

export function pricingFor(model: string): Pricing {
  const found = PRICES[model];
  if (!found) {
    throw new Error(`No published price for ${model}. Add it before billing anything against it.`);
  }
  return found;
}

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

/**
 * Cost in USD, as a 6dp string so it lands in the same minor units as revenue
 * and the ledger nets out in one unit.
 */
export function costOf(model: string, usage: TokenUsage): string {
  const p = pricingFor(model);
  const write = usage.cache_creation_input_tokens ?? 0;
  const read = usage.cache_read_input_tokens ?? 0;

  const usd =
    (usage.input_tokens * p.input +
      usage.output_tokens * p.output +
      write * p.cacheWrite +
      read * p.cacheRead) /
    1_000_000;

  // Round up. A ledger that rounds its own costs down is a ledger with a
  // thumb on it.
  const minor = Math.ceil(usd * 1_000_000);
  return (minor / 1_000_000).toFixed(6);
}

/** Minor units, for the ledger. */
export function costMinor(model: string, usage: TokenUsage): string {
  return String(Math.round(Number(costOf(model, usage)) * 1_000_000));
}
