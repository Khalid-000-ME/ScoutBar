import { campaign, FEE_BPS } from "@/lib/demo";
import { runsFor } from "@/lib/runs";

export const dynamic = "force-dynamic";

/** The campaign at a glance: spend, projected return, the funnel, every deal against its ceiling. */
const usd = (minor: bigint | number) =>
  `$${(Number(minor) / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function Dashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = campaign(id);
  if (!c) return <p className="empty">No campaign.</p>;

  const deals = c.creators.filter((x) => x.priceMinor !== null);
  const spend = deals.reduce((s, x) => s + (x.priceMinor as bigint), 0n);
  const fee = (spend * BigInt(FEE_BPS)) / 10_000n;
  const total = spend + fee;
  const conv = deals.reduce((s, x) => s + x.conversions, 0);
  const value = BigInt(conv) * c.valuePerConversionMinor;
  const per = conv > 0 ? Number(spend) / conv : 0;
  const used = Number(total) / Number(c.budgetMinor);
  const noun = c.conversionDef.replace(/^an? /, "");

  const ns = c.notShown;
  const approached = c.creators.length + ns.over_ceiling + ns.refused + ns.no_reply + ns.declined;
  const negotiated = deals.length + ns.over_ceiling + ns.refused + ns.no_reply;
  const funnel: [string, number][] = [
    ["Assessed", approached],
    ["Negotiated", negotiated],
    ["Replied", negotiated - ns.no_reply],
    ["Agreed under ceiling", deals.length],
  ];
  const outcomes: [string, number, string][] = [
    ["Agreed", deals.length, "good"],
    ["Held above ceiling", ns.over_ceiling, "bad"],
    ["Refused", ns.refused, "mid"],
    ["No reply", ns.no_reply, "light"],
  ];
  const outTotal = outcomes.reduce((s, o) => s + o[1], 0) || 1;
  const maxCeil = Math.max(...deals.map((x) => Number(x.ceilingMinor)), 1);
  const runs = runsFor(id);
  const settled = runs.filter((r) => r.state === "settled").length;
  const txs = runs.reduce((s, r) => s + r.steps.filter((x) => x.hash).length, 0);

  return (
    <div className="dash">
      <div className="dash__kpis">
        <div className="dash__kpi">
          <span>Committed</span>
          <b>{usd(total)}</b>
          <small>of {usd(c.budgetMinor)} budget</small>
        </div>
        <div className="dash__kpi">
          <span>Projected {noun}s</span>
          <b>{conv}</b>
          <small>across {deals.length} deals</small>
        </div>
        <div className="dash__kpi">
          <span>Cost per {noun}</span>
          <b className="is-good">{usd(per)}</b>
          <small>worth {usd(c.valuePerConversionMinor)} each · before fee</small>
        </div>
        <div className="dash__kpi">
          <span>Projected value</span>
          <b>{usd(value)}</b>
          <small>{(Number(value) / Number(total || 1n)).toFixed(1)}× what it costs</small>
        </div>
      </div>

      <div className="dash__grid">
        <section className="dash__card">
          <h3>Budget</h3>
          <div className="dash__meter">
            <span className="ink" style={{ width: `${(Number(spend) / Number(c.budgetMinor)) * 100}%` }} />
            <span className="grey" style={{ width: `${(Number(fee) / Number(c.budgetMinor)) * 100}%` }} />
          </div>
          <div className="dash__legend">
            <span><i className="sw ink" />Creators {usd(spend)}</span>
            <span><i className="sw grey" />Scout Bar fee {usd(fee)}</span>
            <span>{Math.round(used * 100)}% used</span>
          </div>
        </section>

        <section className="dash__card">
          <h3>Negotiation outcomes · {negotiated} creators</h3>
          <div className="dash__stack">
            {outcomes.map(([k, n, tone]) => (
              <span key={k} className={tone} style={{ flex: n }} title={`${k}: ${n}`} />
            ))}
          </div>
          <div className="dash__legend">
            {outcomes.map(([k, n, tone]) => (
              <span key={k}>
                <i className={`sw ${tone}`} />
                {k} {n} · {Math.round((n / outTotal) * 100)}%
              </span>
            ))}
          </div>
        </section>

        <section className="dash__card">
          <h3>Funnel</h3>
          <div className="dash__funnel">
            {funnel.map(([k, n]) => (
              <div key={k}>
                <span>{k}</span>
                <div>
                  <i style={{ width: `${(n / (funnel[0]?.[1] || 1)) * 100}%` }} />
                </div>
                <b>{n}</b>
              </div>
            ))}
          </div>
        </section>

        <section className="dash__card">
          <h3>On chain</h3>
          <div className="dash__chain">
            <div><b>{settled}</b><span>deals settled on Hedera</span></div>
            <div><b>{txs}</b><span>transactions</span></div>
          </div>
          <a className="link-underline dim" href="/runs">See every run</a>
        </section>

        <section className="dash__card dash__card--wide">
          <h3>Every deal against its ceiling</h3>
          <div className="dash__deals">
            {deals.map((x) => (
              <a key={x.hash} href={`/campaigns/${id}/quotes/${x.hash}`}>
                <span className="dash__who">{x.handle}</span>
                <div className="dash__track">
                  <i style={{ width: `${(Number(x.priceMinor) / maxCeil) * 100}%` }} />
                  <em style={{ left: `${(Number(x.ceilingMinor) / maxCeil) * 100}%` }} />
                </div>
                <span className="mono">
                  {usd(x.priceMinor as bigint)} <span className="dim">/ {usd(x.ceilingMinor)}</span>
                </span>
                <span className="mono dim">
                  {usd(Number(x.priceMinor) / Math.max(1, x.conversions))} / {noun.split(" ").pop()}
                </span>
              </a>
            ))}
          </div>
          <div className="dash__legend">
            <span><i className="sw ink" />agreed price</span>
            <span><i className="sw tick" />ceiling</span>
          </div>
        </section>
      </div>
    </div>
  );
}
