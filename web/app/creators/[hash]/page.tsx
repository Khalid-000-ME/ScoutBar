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

  const working: [string, string, string][] = [
    ["Followers", c.followers.toLocaleString(), "The number everyone quotes. Nothing below depends on it directly."],
    [
      "Reach",
      `${reach.toLocaleString()} · ${(c.reachRate * 100).toFixed(1)}%`,
      "Observed from their own posts, not assumed from a platform average.",
    ],
    [
      "Audience fit",
      `${c.fit}/100 → ${c.relevantAudience.toLocaleString()}`,
      "How much of that reach is this brief's audience rather than any audience.",
    ],
    [
      "Conversion rate",
      `${(c.convRate.low * 100).toFixed(1)}–${(c.convRate.high * 100).toFixed(1)}%`,
      `Mid ${(c.convRate.mid * 100).toFixed(1)}%, ${c.confidence} confidence. A wide range is a wide range.`,
    ],
    [
      `Projected ${noun}s`,
      String(c.conversions),
      `Worth ${formatAmount(value)} at ${formatAmount(campaign.valuePerConversionMinor)} each.`,
    ],
    [
      "Ceiling",
      formatAmount(c.ceilingMinor),
      `That, less the ${campaign.targetMarginBps / 100}% margin you keep. The contract refuses a cent above it.`,
    ],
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
          <p className="pane__lede">
            {price === null
              ? c.rationale
              : `${formatAmount(price)} for one post, ${c.conversions} projected ${noun}s, settled in ${c.turns} turn${c.turns === 1 ? "" : "s"} under a ceiling fixed before the first message.`}
          </p>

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
                {SURFACE[c.surface] ?? c.surface} · {hash}.roster.scout.eth
              </span>
            </div>
            <div className="pairs">
              {working.map(([k, v, note]) => (
                <div className="pair" key={k}>
                  <div>
                    <div className="pair__k">{k}</div>
                    <div className="mono" style={{ fontSize: "var(--t-md)", marginTop: 2 }}>
                      {v}
                    </div>
                  </div>
                  <p className="pair__v" style={{ margin: 0, alignSelf: "center" }}>
                    {note}
                  </p>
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
            <div className="card__b">
              <p>
                {c.turns} of a six-turn maximum.
                {c.rateCardMinor !== null && ` They asked ${formatAmount(c.rateCardMinor)}.`}
                {price !== null
                  ? ` Settled at ${formatAmount(price)}.`
                  : c.outcome === "over_ceiling"
                    ? " They never came under the ceiling, so the agent stopped. It cannot pay more; the contract would reject it."
                    : c.outcome === "refused"
                      ? " A permanent decline. This handle is never approached again, on any campaign."
                      : " No reply."}
              </p>
              <p style={{ color: "var(--text-faint)", fontSize: "var(--t-xs)" }}>
                The transcript stays private; its hash is published, so a disputed price can be
                checked against the conversation that produced it.{" "}
                {c.priceBand
                  ? `The roster name carries a band of $${c.priceBand} — never the settled figure.`
                  : "Fewer than three settlements, so no price band is published: a band would identify a single deal."}
              </p>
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
