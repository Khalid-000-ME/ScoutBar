import { commissionMinor, costPerConversionMinor, formatAmount } from "@scout/shared";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";

/**
 * The slate: the screen the whole product resolves to.
 *
 * One row per creator, and the row is ordered the way a decision gets made -
 * price, projected conversions, cost per conversion, then how confident the
 * agent is and why. The cost per conversion is the only column a business
 * already knows how to act on, so it is the one set in the display face.
 *
 * Everything on this page is computed from the two figures in each row rather
 * than stored: the cost per conversion is the quotient of the price and the
 * projection, the commission is 15% of the total, and the ceiling check is a
 * comparison. A screen that displayed a stored cost-per-conversion could show a
 * number that no longer followed from the numbers beside it, which on this
 * particular screen would be the whole product failing quietly.
 *
 * This is a worked example with fixed figures, not a live campaign. Said in as
 * many words at the top of the page, because a demo that looks live and is not
 * is the fastest way to lose a reader who checks.
 */

interface Row {
  hash: string;
  priceMinor: bigint;
  ceilingMinor: bigint;
  conversions: number;
  range: [number, number];
  confidence: "high" | "medium" | "low";
  rationale: string;
  overlap?: string;
}

const ROWS: Row[] = [
  {
    hash: "a41f09c2",
    priceMinor: 68_000_000n,
    ceilingMinor: 73_600_000n,
    conversions: 23,
    range: [16, 31],
    confidence: "medium",
    rationale:
      "Replies are about Postgres hosting costs rather than features. Audience is small-team backend engineers, which is the brief almost exactly.",
  },
  {
    hash: "19dd4e8b",
    priceMinor: 55_000_000n,
    ceilingMinor: 61_200_000n,
    conversions: 19,
    range: [11, 28],
    confidence: "medium",
    rationale:
      "Writes about CI pipelines weekly. Fit is good but not exact - half the audience is frontend, and the conversion estimate is carried by intent rather than reach.",
  },
  {
    hash: "f03c18da",
    priceMinor: 71_000_000n,
    ceilingMinor: 71_400_000n,
    conversions: 22,
    range: [9, 34],
    confidence: "low",
    rationale:
      "Right niche, but only eleven posts in ninety days and the engagement is uneven. The range is wide because there is not much to read.",
  },
  {
    hash: "6c21ba70",
    priceMinor: 42_000_000n,
    ceilingMinor: 58_800_000n,
    conversions: 18,
    range: [12, 25],
    confidence: "high",
    rationale:
      "Smallest audience on the slate and the highest intent on it. Posts about self-hosting costs and the replies are people who already pay for tooling.",
    overlap: "19dd4e8b",
  },
  {
    hash: "b7e4d019",
    priceMinor: 38_000_000n,
    ceilingMinor: 44_000_000n,
    conversions: 13,
    range: [7, 20],
    confidence: "medium",
    rationale:
      "Newsletter rather than a feed, so reach is reliable and small. Opened at $24 and settled quickly; no published rate card to anchor against.",
  },
];

const FEE_BPS = 1500;

export default function Slate() {
  const total = ROWS.reduce((sum, r) => sum + r.priceMinor, 0n);
  const projected = ROWS.reduce((sum, r) => sum + r.conversions, 0);
  const blended = costPerConversionMinor(total, projected);
  const commission = commissionMinor(total, FEE_BPS);
  const budget = 1_600_000_000n;

  return (
    <>
      <Nav />
      <main>
        <section className="beat beat--loose" id="top">
          <div className="bleed">
            <p className="eyebrow--path">
              Tinybase, December<span>/</span>the slate
            </p>
            <h1 className="plate plate--xl" style={{ maxWidth: "24ch", marginBottom: "var(--s-5)" }}>
              Five deals. $2.88 a signup.
            </h1>
            <p className="body" style={{ maxWidth: "62ch", marginBottom: "var(--s-3)" }}>
              Forty negotiations produced these five. Each price is at or under the ceiling that was
              computed for that creator before the first message was sent, and the ceiling is
              enforced by the escrow contract rather than by the agent&rsquo;s own good intentions.
            </p>
            <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
              A worked example with fixed figures. Nothing on this page is a live campaign.
            </p>

            {/* The totals first. Someone deciding whether to read the rows wants
                to know whether the whole slate is affordable before they do. */}
            <div className="stats" style={{ marginTop: "var(--s-7)" }}>
              {[
                { label: "Total", value: formatAmount(total), note: `Budget ${formatAmount(budget)}` },
                {
                  label: "Projected signups",
                  value: String(projected),
                  note: "At the mid estimate of each row",
                },
                {
                  label: "Cost per signup",
                  value: blended === null ? "—" : formatAmount(blended),
                  note: "Blended across the slate",
                },
                {
                  label: "Commission",
                  value: formatAmount(commission),
                  note: "15% flat, on approval only",
                },
                {
                  label: "Within budget",
                  value: total <= budget ? "Yes" : "No",
                  note: total <= budget ? `${formatAmount(budget - total)} unspent` : "Drop a row",
                },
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
            <div className="rows">
              {ROWS.map((row, index) => {
                const cpc = costPerConversionMinor(row.priceMinor, row.conversions);
                const headroom = row.ceilingMinor - row.priceMinor;
                return (
                  <div className="row row--slate" key={row.hash}>
                    <span className="row__index">{String(index + 1).padStart(2, "0")}</span>

                    <div style={{ minWidth: 0 }}>
                      <div className="mono" style={{ fontSize: "var(--t-sm)" }}>
                        {row.hash}&hellip;
                      </div>
                      <div
                        className="mono"
                        style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 4 }}
                      >
                        {row.hash}.roster.scout.eth
                      </div>
                    </div>

                    {/* Price, and how much room was left under the ceiling. The
                        headroom is the honest version of "we got a good deal":
                        a settlement one cent under the ceiling is not a win. */}
                    <div>
                      <div className="mono" style={{ fontSize: "var(--t-md)" }}>
                        {formatAmount(row.priceMinor)}
                      </div>
                      <div
                        className="mono"
                        style={{
                          fontSize: "0.625rem",
                          color: headroom > 5_000_000n ? "var(--refund)" : "var(--text-faint)",
                          marginTop: 4,
                        }}
                      >
                        {formatAmount(headroom)} under ceiling
                      </div>
                    </div>

                    {/* The headline number, in the display face, with the range
                        beneath it rather than hidden behind a tooltip. */}
                    <div>
                      <div
                        className="display"
                        style={{ fontSize: "var(--t-lg)", lineHeight: 1.1 }}
                      >
                        {cpc === null ? "—" : formatAmount(cpc)}
                      </div>
                      <div
                        className="mono"
                        style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 4 }}
                      >
                        {row.conversions} signups &middot; range {row.range[0]}&ndash;{row.range[1]}
                        {" "}
                        &middot; {row.confidence}
                      </div>
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <p
                        style={{
                          fontSize: "var(--t-xs)",
                          color: "var(--text-dim)",
                          lineHeight: 1.55,
                          margin: 0,
                        }}
                      >
                        {row.rationale}
                      </p>
                      {row.overlap && (
                        <p
                          className="mono"
                          style={{
                            fontSize: "0.625rem",
                            color: "var(--forfeit)",
                            marginTop: 6,
                            marginBottom: 0,
                          }}
                        >
                          Audience overlaps {row.overlap}&hellip; &mdash; approving both pays twice
                          for some of the same people.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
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
              Thirty-five of the forty negotiations are not on this slate. Eleven creators held
              above their ceiling and the agent walked away, nine refused outright and will never be
              approached again, and fifteen never replied. The declines are published too, on the
              same topic, with the reason for each.
            </p>
          </div>
        </section>

        <section className="beat invert beat--close" id="approve">
          <div className="bleed">
            <div className="close">
              <div className="close__lead">
                <p className="eyebrow eyebrow--path">
                  <span>[03]</span> Approval
                </p>
                <h2 className="plate plate--lg">
                  Nothing moves until you name the deals.
                </h2>
              </div>
              <div className="close__side">
                <p className="close__note">
                  Approval goes through the business&rsquo;s own governed Account, one deal at a
                  time, at any size. There is no threshold below which the agent may commit, no
                  approve-everything, and a deal priced above its ceiling is blocked outright rather
                  than queued for a human to wave through.
                </p>
                <div className="close__actions">
                  <a className="btn" href="/ledger">
                    See what settled
                  </a>
                  <a className="btn btn--ghost" href="/">
                    Back to the start
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
