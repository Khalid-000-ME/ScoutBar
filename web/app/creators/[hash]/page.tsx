import { commissionMinor, costPerConversionMinor, formatAmount } from "@scout/shared";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { creator, FEE_BPS } from "@/lib/demo";

/**
 * One creator, and the whole case for or against buying from them.
 *
 * The order of this page is the order the decision actually gets made, and it
 * is deliberately not the order a media kit would use. Followers appear late
 * and small. What appears first is the price and what it buys, because the
 * claim the product is built on is that the follower count is the least
 * informative number on the page.
 *
 * The arithmetic is recomputed here from the stored inputs rather than read
 * from a stored result, so a figure on this page cannot drift away from the
 * figures beside it.
 */

const SURFACE: Record<string, string> = {
  x: "X",
  farcaster: "Farcaster",
  youtube: "YouTube",
  twitch: "Twitch",
};

export default async function CreatorPage({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const found = creator(hash);

  if (!found) {
    return (
      <>
        <Nav />
        <main className="app">
          <section className="beat beat--loose">
            <div className="bleed">
              <h1 className="plate plate--lg">No creator by that hash.</h1>
              <p className="body" style={{ marginTop: "var(--s-4)" }}>
                <a className="link-underline" href="/campaigns">
                  Back to the campaigns
                </a>
              </p>
            </div>
          </section>
        </main>
        <Footer />
      </>
    );
  }

  const { creator: c, campaign } = found;
  const price = c.priceMinor;
  const cpa = price === null ? null : costPerConversionMinor(price, c.conversions);
  const headroom = price === null ? null : c.ceilingMinor - price;

  // The ceiling, shown as its own working rather than as a result. Someone who
  // disagrees with the number should be able to see which input they disagree
  // with, because that is the only argument worth having about a price.
  const reachable = Math.round(c.followers * c.reachRate);
  const valueAtMid = BigInt(c.conversions) * campaign.valuePerConversionMinor;

  const steps: { label: string; value: string; note: string }[] = [
    {
      label: "Followers",
      value: c.followers.toLocaleString(),
      note: "The number everyone quotes. Nothing below depends on it directly.",
    },
    {
      label: "Reach",
      value: `${reachable.toLocaleString()} (${(c.reachRate * 100).toFixed(1)}%)`,
      note: "Observed from their own last posts, not assumed from the platform average.",
    },
    {
      label: "Audience fit",
      value: `${c.fit}/100 → ${c.relevantAudience.toLocaleString()}`,
      note: "How much of that reach is the brief's audience rather than any audience.",
    },
    {
      label: "Conversion rate",
      value: `${(c.convRate.low * 100).toFixed(1)}–${(c.convRate.high * 100).toFixed(1)}%`,
      note: `Mid ${(c.convRate.mid * 100).toFixed(1)}%. Confidence ${c.confidence}; a wide range is a wide range.`,
    },
    {
      label: `Projected ${campaign.conversionDef.replace(/^an? /, "")}s`,
      value: String(c.conversions),
      note: `At the mid estimate. Worth ${formatAmount(valueAtMid)} at ${formatAmount(campaign.valuePerConversionMinor)} each.`,
    },
    {
      label: "Ceiling",
      value: formatAmount(c.ceilingMinor),
      note: `That value less the ${campaign.targetMarginBps / 100}% margin you asked to keep. The contract will not approve a cent above it.`,
    },
  ];

  return (
    <>
      <Nav />
      <main className="app">
        <section className="beat beat--loose" id="top">
          <div className="bleed">
            <p className="eyebrow--path">
              <a className="link-underline" href={`/campaigns/${campaign.id}`}>
                {campaign.name}
              </a>
              <span>/</span>
              {c.handle}
            </p>

            <h1 className="plate plate--xl" style={{ maxWidth: "20ch", marginBottom: "var(--s-4)" }}>
              {price === null
                ? "No deal here."
                : `${cpa === null ? "—" : formatAmount(cpa)} a ${campaign.conversionDef.replace(/^an? /, "")}.`}
            </h1>

            <p className="body" style={{ maxWidth: "62ch", marginBottom: "var(--s-3)" }}>
              {price === null ? (
                <>{c.rationale}</>
              ) : (
                <>
                  {formatAmount(price)} for one post, {c.conversions} projected{" "}
                  {campaign.conversionDef.replace(/^an? /, "")}s, {formatAmount(headroom as bigint)}{" "}
                  of room left under the ceiling. The price came out of a negotiation that ran{" "}
                  {c.turns} turn{c.turns === 1 ? "" : "s"}, and the ceiling was fixed before the
                  first message was sent.
                </>
              )}
            </p>

            <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
              {hash}.roster.scout.eth {" · "} {SURFACE[c.surface] ?? c.surface}
              {c.priceBand && ` · published band $${c.priceBand}`}
            </p>

            <p className="demo-note" style={{ marginTop: "var(--s-6)" }}>
              <b>WORKED EXAMPLE</b>
              <span>Fixed figures. No creator here was contacted and no deal exists.</span>
            </p>

            {/* The headline figures. */}
            <div className="stats" style={{ marginTop: "var(--s-6)" }}>
              {[
                {
                  label: "Price",
                  value: price === null ? "—" : formatAmount(price),
                  note:
                    c.rateCardMinor === null
                      ? "No published rate card to anchor against"
                      : `Asked ${formatAmount(c.rateCardMinor)}`,
                },
                {
                  label: "Ceiling",
                  value: formatAmount(c.ceilingMinor),
                  note: "Computed before contact, enforced in the contract",
                },
                {
                  label: `Cost per ${campaign.conversionDef.replace(/^an? /, "")}`,
                  value: cpa === null ? "—" : formatAmount(cpa),
                  note: "Price over the mid projection",
                },
                {
                  label: "Commission",
                  value: price === null ? "0.00 USDC" : formatAmount(commissionMinor(price, FEE_BPS)),
                  note: "15%, on settlement only",
                },
                {
                  label: "Deal state",
                  value: c.dealState,
                  note:
                    c.dealState === "quoted"
                      ? "Waiting on your approval"
                      : c.dealState === "none"
                        ? "Nothing was ever quoted"
                        : "On chain",
                },
              ].map((item) => (
                <div key={item.label} className="stat">
                  <span className="stat__label">{item.label}</span>
                  <span className="stat__value">{item.value}</span>
                  <span className="stat__note">{item.note}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------- how the price was got */}
        <section className="beat beat--loose" id="working">
          <div className="bleed">
            <p className="eyebrow eyebrow--path">
              <span>[02]</span> The working
            </p>
            <h2 className="plate plate--lg" style={{ maxWidth: "26ch", marginBottom: "var(--s-5)" }}>
              Six numbers, in the order that matters.
            </h2>

            <div className="rows">
              {steps.map((step, i) => (
                <div className="row row--pair" key={step.label}>
                  <span className="row__index">{String(i + 1).padStart(2, "0")}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
                      {step.label}
                    </div>
                    <div className="display" style={{ fontSize: "var(--t-lg)", lineHeight: 1.15, marginTop: 2 }}>
                      {step.value}
                    </div>
                  </div>
                  <p style={{ fontSize: "var(--t-xs)", color: "var(--text-dim)", lineHeight: 1.6, margin: 0 }}>
                    {step.note}
                  </p>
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
              {c.rationale}
              {c.overlapsWith && (
                <>
                  {" "}
                  Audience overlaps {c.overlapsWith}&hellip; &mdash; approving both pays twice for
                  some of the same people.
                </>
              )}
            </p>
          </div>
        </section>

        {/* ----------------------------------------------- the record of them */}
        <section className="beat beat--loose" id="record">
          <div className="bleed">
            <div className="console-split">
              <div>
                <p className="eyebrow eyebrow--path">
                  <span>[03]</span> What they post
                </p>
                <h2 className="plate" style={{ marginBottom: "var(--s-5)" }}>
                  The evidence the score was read off.
                </h2>

                <div className="rows">
                  {c.lastPosts.map((post) => (
                    <div className="row row--pair" key={post.at}>
                      <span className="row__index">{post.at}</span>
                      <p style={{ fontSize: "var(--t-sm)", lineHeight: 1.6, margin: 0, gridColumn: "span 2" }}>
                        {post.text}
                        <span
                          className="mono"
                          style={{ display: "block", fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 6 }}
                        >
                          {post.replies} replies
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: "grid", gap: "var(--s-5)" }}>
                <div className="panel">
                  <div className="panel__head">
                    <span>Track record</span>
                    <span className="tag">{c.deliveries} delivered</span>
                  </div>
                  <div className="panel__note">
                    <p style={{ margin: 0 }}>
                      {c.deliveries === 0
                        ? "Never delivered a post through Scout. The floor book has nothing on them, so nothing here is discounted for reliability."
                        : `${c.deliveries} post${c.deliveries === 1 ? "" : "s"} delivered through Scout and verified before the escrow released.`}
                    </p>
                    <p style={{ margin: "var(--s-3) 0 0" }}>
                      {c.medianResponseHours === null
                        ? "No reply history."
                        : `Median reply ${c.medianResponseHours}h.`}{" "}
                      {c.sponsoredPostsLast90d === 0
                        ? "No sponsored posts in ninety days, which is why their audience still believes them."
                        : `${c.sponsoredPostsLast90d} sponsored post${c.sponsoredPostsLast90d === 1 ? "" : "s"} in ninety days.`}
                    </p>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel__head">
                    <span>Negotiation</span>
                    <span className="tag">{c.outcome.replace(/_/g, " ")}</span>
                  </div>
                  <div className="panel__note">
                    <p style={{ margin: 0 }}>
                      {c.turns} turn{c.turns === 1 ? "" : "s"} of a six-turn maximum.
                      {c.rateCardMinor !== null && ` They asked ${formatAmount(c.rateCardMinor)}.`}
                      {price !== null
                        ? ` Settled at ${formatAmount(price)}.`
                        : c.outcome === "over_ceiling"
                          ? " They never came under the ceiling, so the agent stopped. It cannot pay more; the contract would reject it."
                          : c.outcome === "refused"
                            ? " Recorded as a permanent decline. This handle is never approached again, on any campaign."
                            : " No reply."}
                    </p>
                    <p
                      className="mono"
                      style={{ fontSize: "0.625rem", color: "var(--text-faint)", margin: "var(--s-3) 0 0" }}
                    >
                      The transcript is not published. Its hash is, on the consensus topic, so a
                      disputed price can be checked against the conversation that produced it
                      without the conversation being public.
                    </p>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel__head">
                    <span>What is public</span>
                  </div>
                  <div className="panel__note">
                    <p style={{ margin: 0 }}>
                      {hash}.roster.scout.eth carries{" "}
                      {c.priceBand
                        ? `a price band of $${c.priceBand}, a delivery count and a response time.`
                        : "a delivery count and a response time, and no price band - fewer than three settlements, so a band would identify a single deal."}{" "}
                      Never a handle, never a settled figure, never a brief.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="beat invert beat--close" id="decide">
          <div className="bleed">
            <div className="close">
              <div className="close__lead">
                <p className="eyebrow eyebrow--path">
                  <span>[04]</span> Decision
                </p>
                <h2 className="plate plate--lg">
                  {price === null ? "Nothing to decide." : "Yours to approve, not the agent’s."}
                </h2>
              </div>
              <div className="close__side">
                <p className="close__note">
                  {price === null
                    ? "There is no quote on this creator, so there is nothing for the governed Account to approve and nothing in escrow."
                    : "Approval goes through your own governed Account, one deal at a time, at any size. A price above the ceiling is rejected by the contract rather than queued for someone to wave through."}
                </p>
                <div className="close__actions">
                  <a className="btn" href={`/campaigns/${campaign.id}`}>
                    Back to the campaign
                  </a>
                  <a className="btn btn--ghost" href="/funds">
                    Funds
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
