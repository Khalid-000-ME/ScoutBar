import { commissionMinor, costPerConversionMinor, formatAmount } from "@scout/shared";
import { Shell } from "@/components/Shell";
import { creator, FEE_BPS } from "@/lib/demo";

/**
 * One creator, on one screen.
 *
 * The order is the order the decision gets made, and it is deliberately not
 * the order a media kit would use: followers appear in the working, late and
 * small, only to show that nothing below them depends on them.
 *
 * The arithmetic is recomputed here from the stored inputs rather than read
 * from a stored result, so a figure cannot drift away from the ones beside it.
 */

const SURFACE: Record<string, string> = { x: "X", farcaster: "Farcaster", youtube: "YouTube", twitch: "Twitch" };

export default async function CreatorPage({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const found = creator(hash);

  if (!found) {
    return (
      <Shell>
        <div className="bar">
          <span className="bar__title">Not found</span>
        </div>
        <div className="pane__body">
          <div className="pane__pad">
            <h1 className="pane__h">No creator by that hash.</h1>
            <p className="pane__lede">
              <a className="link-underline" href="/campaigns">
                Back to the campaigns
              </a>
            </p>
          </div>
        </div>
      </Shell>
    );
  }

  const { creator: c, campaign } = found;
  const noun = campaign.conversionDef.replace(/^an? /, "");
  const price = c.priceMinor;
  const cpa = price === null ? null : costPerConversionMinor(price, c.conversions);
  const reach = Math.round(c.followers * c.reachRate);
  const value = BigInt(c.conversions) * campaign.valuePerConversionMinor;

  /**
   * The derivation, one step per line.
   *
   * It used to carry a sentence of explanation beside every figure. The
   * arrows are the explanation: this many people, this much of them reached,
   * this much of that relevant, this many customers, this much it is worth.
   * A reader who wants the reasoning has the rubric; a reader looking at a
   * price wants the chain.
   */
  const working: [string, string][] = [
    ["Followers", c.followers.toLocaleString()],
    ["Reach", `${reach.toLocaleString()} · ${(c.reachRate * 100).toFixed(1)}%`],
    ["Fit", `${c.fit}/100 → ${c.relevantAudience.toLocaleString()}`],
    ["Conversion", `${(c.convRate.low * 100).toFixed(1)}–${(c.convRate.high * 100).toFixed(1)}% · ${c.confidence}`],
    [`Projected ${noun}s`, `${c.conversions} → ${formatAmount(value).replace(" USDC", "")}`],
    ["Ceiling", formatAmount(c.ceilingMinor).replace(" USDC", "")],
  ];

  return (
    <Shell>
      <div className="bar">
        <a className="bar__title link-underline" href={`/campaigns/${campaign.id}`}>
          {campaign.name}
        </a>
        <span className="bar__sub">/ {c.handle}</span>
        <div className="bar__actions">
          <span className="tag">{c.dealState}</span>
        </div>
      </div>

      <div className="pane__body">
        <div className="pane__pad">
          <h1 className="pane__h">
            {price === null ? "No deal here." : `${cpa === null ? "—" : formatAmount(cpa)} a ${noun}.`}
          </h1>
          {price === null && <p className="pane__lede">{c.rationale}</p>}

          <div className="figs">
            <div className="fig">
              <span className="fig__k">Price</span>
              <span className="fig__v">{price === null ? "—" : formatAmount(price)}</span>
              <span className="fig__n">
                {c.rateCardMinor === null ? "No rate card" : `Asked ${formatAmount(c.rateCardMinor)}`}
              </span>
            </div>
            <div className="fig">
              <span className="fig__k">Ceiling</span>
              <span className="fig__v">{formatAmount(c.ceilingMinor)}</span>
              <span className="fig__n">Fixed before contact</span>
            </div>
            <div className="fig">
              <span className="fig__k">Per {noun}</span>
              <span className="fig__v">{cpa === null ? "—" : formatAmount(cpa)}</span>
              <span className="fig__n">At the mid projection</span>
            </div>
            <div className="fig">
              <span className="fig__k">Commission</span>
              <span className="fig__v">
                {price === null ? "0.00" : formatAmount(commissionMinor(price, FEE_BPS)).replace(" USDC", "")}
              </span>
              <span className="fig__n">15%, on settlement</span>
            </div>
            <div className="fig">
              <span className="fig__k">Delivered</span>
              <span className="fig__v">{c.deliveries}</span>
              <span className="fig__n">
                {c.medianResponseHours === null ? "No reply history" : `Replies in ~${c.medianResponseHours}h`}
              </span>
            </div>
          </div>

          <div className="card">
            <div className="card__h">
              <span>How the ceiling was got</span>
              <span>
                {SURFACE[c.surface] ?? c.surface} · {hash}.roster.scoutbar.eth
              </span>
            </div>
            <div className="pairs">
              {working.map(([k, v]) => (
                <div className="pair" key={k} style={{ gridTemplateColumns: "11rem minmax(0,1fr)" }}>
                  <span className="pair__k">{k}</span>
                  <span className="mono" style={{ fontSize: "var(--t-sm)" }}>
                    {v}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card__h">
              <span>Negotiation</span>
              <span className={`tag${c.outcome === "agreed" ? " tag--good" : c.outcome === "no_reply" ? "" : " tag--bad"}`}>
                {c.outcome.replace(/_/g, " ")}
              </span>
            </div>
            <div className="pairs">
              {(
                [
                  ["Turns", `${c.turns} of 6`],
                  ["They asked", c.rateCardMinor === null ? "no rate card" : formatAmount(c.rateCardMinor).replace(" USDC", "")],
                  ["Settled", price === null ? "—" : formatAmount(price).replace(" USDC", "")],
                  ["Published band", c.priceBand ? `$${c.priceBand}` : "none"],
                ] as [string, string][]
              ).map(([k, v]) => (
                <div className="pair" key={k} style={{ gridTemplateColumns: "11rem minmax(0,1fr)" }}>
                  <span className="pair__k">{k}</span>
                  <span className="mono" style={{ fontSize: "var(--t-sm)" }}>
                    {v}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card__h">
              <span>What they post</span>
              <span>
                {c.sponsoredPostsLast90d} sponsored in 90 days
              </span>
            </div>
            <div className="pairs">
              {c.lastPosts.map((p) => (
                <div className="pair" key={p.at} style={{ gridTemplateColumns: "5rem minmax(0, 1fr)" }}>
                  <span className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
                    {p.at}
                  </span>
                  <div>
                    <p style={{ margin: 0, fontSize: "var(--t-sm)", lineHeight: 1.6 }}>{p.text}</p>
                    <span className="mono" style={{ fontSize: "0.625rem", color: "var(--text-faint)" }}>
                      {p.replies} replies
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {c.overlapsWith && (
            <p style={{ fontSize: "var(--t-xs)", color: "var(--forfeit)", margin: 0 }}>
              Audience overlaps {c.overlapsWith} — approving both pays twice for some of the same
              people.
            </p>
          )}
        </div>
      </div>
    </Shell>
  );
}
