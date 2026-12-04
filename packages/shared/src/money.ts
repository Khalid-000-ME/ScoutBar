/**
 * Minor-unit money handling.
 *
 * Stakes are small - half a dollar - and the whole economic argument rests on
 * the ledger adding up, so amounts are carried as bigint minor units and only
 * formatted at the edge. No floats anywhere near a balance.
 */

export const USDC_DECIMALS = 6;

export function toMinor(amount: string, decimals = USDC_DECIMALS): bigint {
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) throw new Error(`Not a positive decimal amount: ${amount}`);
  const [whole, fraction = ""] = trimmed.split(".");
  if (fraction.length > decimals) {
    throw new Error(`${amount} has more than ${decimals} decimal places and would silently lose value.`);
  }
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

export function fromMinor(minor: bigint | string, decimals = USDC_DECIMALS): string {
  const value = typeof minor === "string" ? BigInt(minor) : minor;
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const unit = 10n ** BigInt(decimals);
  const whole = abs / unit;
  const fraction = (abs % unit).toString().padStart(decimals, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

/** Display form: "0.50 USDC". Render with tabular figures so it stops jittering. */
export function formatAmount(minor: bigint | string, symbol = "USDC", dp = 2): string {
  const full = fromMinor(minor);
  const [whole, fraction = ""] = full.split(".");
  return `${whole}.${fraction.slice(0, dp).padEnd(dp, "0")} ${symbol}`;
}

/**
 * USD costs (inference, gas) are tracked at 6dp alongside revenue so the ledger
 * nets out in one unit. Anthropic bills per million tokens, which lands well
 * below a cent per judgment.
 */
export function usdFromTokens(
  inputTokens: number,
  outputTokens: number,
  cachedInputTokens: number,
  pricing: { input: number; output: number; cachedInput: number },
): bigint {
  const dollars =
    ((inputTokens - cachedInputTokens) * pricing.input +
      cachedInputTokens * pricing.cachedInput +
      outputTokens * pricing.output) /
    1_000_000;
  return BigInt(Math.round(dollars * 10 ** USDC_DECIMALS));
}
