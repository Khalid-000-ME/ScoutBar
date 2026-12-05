import { REASON_LABEL, formatAmount, truncate } from "@scout/shared";
import type { Report } from "./outcomes.js";

/**
 * The backtest, printed.
 *
 * The misses are printed as prominently as the hits, and that is not modesty.
 * A backtest with no failures in it is not believed by anybody who has ever run
 * one, so hiding them costs more credibility than they do. They are also the
 * most interesting thing in the output: a miss with a reason attached is the
 * only evidence anywhere that the screener is making calls rather than
 * pattern-matching enthusiasm.
 */
export function render(report: Report): string {
  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  const lines: string[] = [];

  lines.push(`Pool as of ${report.asOf}`);
  lines.push("");
  lines.push(`  decided            ${report.decided}`);
  lines.push(`  backed             ${report.backed}`);
  lines.push(`  declined           ${report.declined}`);
  lines.push("");
  lines.push(`  still active, backed      ${pct(report.hitRate)}`);
  lines.push(`  stopped, as declined      ${pct(report.declineAccuracy)}`);
  // The number the other two have to be read against. A hit rate above the
  // base rate is a screener; at or below it, it is a coin.
  lines.push(`  still active, whole pool  ${pct(report.baseRate)}   <- the bar`);
  lines.push("");
  lines.push(`  would have paid    ${formatAmount(report.wouldHavePaidMinor)}`);
  lines.push(`  placements worth   ${formatAmount(report.placementsWorthMinor)}`);

  if (report.worstCalls.length > 0) {
    lines.push("");
    lines.push("  Backed, and they stopped:");
    for (const s of report.worstCalls) {
      lines.push(
        `    ${truncate(s.handleHash)}  ${REASON_LABEL[s.decision.reason]}  ` +
          `p${s.decision.persistence}/c${s.decision.ceiling}  ${s.decision.confidence}`,
      );
      lines.push(`      "${s.decision.rationale}"`);
    }
  }

  if (report.biggestMisses.length > 0) {
    lines.push("");
    lines.push("  Declined, and they became something:");
    for (const s of report.biggestMisses) {
      lines.push(
        `    ${truncate(s.handleHash)}  ${REASON_LABEL[s.decision.reason]}  ` +
          `now worth ${formatAmount(s.outcome.placementValueMinor)}`,
      );
      lines.push(`      "${s.decision.rationale}"`);
    }
  }

  return lines.join("\n");
}
