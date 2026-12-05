import { formatAmount } from "@scout/shared";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";

/**
 * The ledger.
 *
 * Revenue and cost in one unit, in one column, with the running net beside each
 * line. Two things are deliberately absent and both are the point:
 *
 *  - **No creator payouts.** Scout Bar never pays a creator from its own balance.
 *    The business's money funds the deal and sits in escrow until the post is
 *    verified, so a payout is not a cost line here - it passes through a
 *    contract this agent cannot spend from.
 *  - **No "projected" or "annualised" anything.** Every row is a transaction
 *    that happened, and the inference rows are billed from the token counts the
 *    API reported rather than estimated from input length. A cost line that was
 *    guessed is worse than no cost line.
 *
 * This is a worked example with fixed figures. The live version reads the same
 * rows off the consensus topic and links each one to HashScan.
 */

interface Entry {
  kind: "revenue" | "cost";
  category: string;
  amountMinor: bigint;
  note: string;
  at: string;
}

const ENTRIES: Entry[] = [
  { kind: "revenue", category: "brief_fee", amountMinor: 150_000_000n, note: "Tinybase, campaign fee", at: "05 Dec 09:12" },
  { kind: "cost", category: "surface_api", amountMinor: 4_000_000n, note: "Candidate pool, 4,112 accounts", at: "05 Dec 09:40" },
  { kind: "cost", category: "inference", amountMinor: 15_800_000n, note: "Wide pass, 4,112 candidates, Haiku 5.5, rubric cached", at: "05 Dec 10:28" },
  { kind: "cost", category: "inference", amountMinor: 2_100_000n, note: "Assessment, 101 candidates, Opus 5.5, adaptive", at: "05 Dec 11:05" },
  { kind: "cost", category: "hcs_submit", amountMinor: 190_000n, note: "101 assessments, 61 of them declines", at: "05 Dec 11:06" },
  { kind: "cost", category: "inference", amountMinor: 23_400_000n, note: "40 negotiations, 580 turns", at: "05 Dec 15:51" },
  { kind: "cost", category: "hcs_submit", amountMinor: 120_000n, note: "40 negotiation records", at: "05 Dec 15:52" },
  { kind: "cost", category: "gas", amountMinor: 80_000n, note: "5 quotes, 5 approvals, 5 escrows", at: "05 Dec 16:30" },
  { kind: "cost", category: "ens_write", amountMinor: 1_400_000n, note: "5 roster subnames, 1 campaign name", at: "05 Dec 17:02" },
  { kind: "revenue", category: "commission", amountMinor: 10_200_000n, note: "a41f09c2 settled at $68", at: "07 Dec 14:19" },
  { kind: "revenue", category: "commission", amountMinor: 8_250_000n, note: "19dd4e8b settled at $55", at: "08 Dec 09:03" },
  { kind: "revenue", category: "commission", amountMinor: 6_300_000n, note: "6c21ba70 settled at $42", at: "08 Dec 11:47" },
];

/** Whole dollars, for a headline. `formatAmount` with no decimals leaves the point behind. */
function whole(minor: bigint): string {
  return `$${minor / 1_000_000n}`;
}

export default function Ledger() {
  // The running net is computed here rather than stored per row, so a row that
  // was edited cannot leave a balance that does not follow from the column
  // above it.
  let balance = 0n;
  const rows = ENTRIES.map((entry) => {
    balance += entry.kind === "revenue" ? entry.amountMinor : -entry.amountMinor;
    return { ...entry, balanceMinor: balance };
  });

  const revenue = ENTRIES.filter((e) => e.kind === "revenue").reduce((s, e) => s + e.amountMinor, 0n);
  const cost = ENTRIES.filter((e) => e.kind === "cost").reduce((s, e) => s + e.amountMinor, 0n);

  return (
    <>
      <Nav />
      <main>
        <section className="beat beat--loose" id="top">
          <div className="bleed">
            <p className="eyebrow--path">
              The books<span>/</span>one campaign
            </p>
            <h1 className="plate plate--xl" style={{ maxWidth: "22ch", marginBottom: "var(--s-5)" }}>
              Earned {whole(revenue)}. Spent {whole(cost)}.
            </h1>
            <p className="body" style={{ maxWidth: "62ch", marginBottom: "var(--s-3)" }}>
              Every line is a transaction, and the inference lines are billed from the token counts
              the API reported rather than estimated. There is no creator payout here, because Scout Bar
              never pays a creator from its own balance &mdash; the business&rsquo;s money funds the
              deal and sits in escrow until the post exists.
            </p>
            <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
              A worked example with fixed figures. The live version reads these rows off the
              consensus topic.
            </p>

            <div className="stats" style={{ marginTop: "var(--s-7)" }}>
              {[
                { label: "Revenue", value: formatAmount(revenue), note: "Fee, and commission on three settlements" },
                { label: "Cost", value: formatAmount(cost), note: "Inference, consensus, gas, ENS" },
                {
                  label: "Net",
                  value: formatAmount(balance),
                  note: balance > 0n ? "Positive on the first campaign" : "Still underwater",
                },
                { label: "Capital at risk", value: "0.00 USDC", note: "Scout Bar fronts nothing, ever" },
              ].map((item) => (
                <div key={item.label} className="stat">
                  <span className="stat__label">{item.label}</span>
                  <span className="stat__value">{item.value}</span>
                  <span className="stat__note">{item.note}</span>
                </div>
              ))}
            </div>

            {/* The rows share the opening beat rather than starting a new one.
                A full-height break between the totals and the lines they are
                totals of reads as a missing section, not as a pause. */}
            {/* Newest last rather than newest first: the net climbing down the
                page is the thing worth looking at, and it only reads as a climb
                in the order it happened. */}
            <div className="index index--ledger">
              {rows.map((row, index) => (
                <div
                  key={`${row.at}-${row.note}`}
                  className={`index__row${row.kind === "revenue" ? " index__row--live" : ""}`}
                >
                  <span className="index__num">{String(index + 1).padStart(2, "0")}</span>

                  <div style={{ minWidth: 0 }}>
                    <div className="index__name">{row.note}</div>
                    <div
                      className="mono"
                      style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 4 }}
                    >
                      {row.category}
                    </div>
                  </div>

                  <span className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", whiteSpace: "nowrap" }}>
                    {row.at}
                  </span>

                  <span
                    className="mono"
                    style={{
                      fontSize: "var(--t-sm)",
                      whiteSpace: "nowrap",
                      color: row.kind === "revenue" ? "var(--refund)" : "var(--text-dim)",
                    }}
                  >
                    {row.kind === "revenue" ? "+" : "−"}
                    {formatAmount(row.amountMinor)}
                  </span>

                  <span
                    className="mono"
                    style={{
                      fontSize: "var(--t-xs)",
                      whiteSpace: "nowrap",
                      color: row.balanceMinor >= 0n ? "var(--text)" : "var(--forfeit)",
                    }}
                  >
                    {formatAmount(row.balanceMinor)}
                  </span>
                </div>
              ))}
            </div>

            <p
              className="mono"
              style={{
                fontSize: "var(--t-xs)",
                color: "var(--text-faint)",
                marginTop: "var(--s-6)",
                maxWidth: "70ch",
                lineHeight: 1.7,
              }}
            >
              Two of the five approved deals have not settled yet. Their commission is not in this
              column, and will not be until the posts exist and the escrow releases.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
