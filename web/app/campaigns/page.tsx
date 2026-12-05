import { costPerConversionMinor, formatAmount } from "@scout/shared";
import { Shell } from "@/components/Shell";
import { CAMPAIGNS, type Campaign } from "@/lib/demo";

/**
 * The campaign list.
 *
 * Four columns of fact per row and nothing else. The only figure in the
 * display face is the cost per conversion, because it is the only one a
 * business already knows how to act on; the rest support it.
 */

const STATE: Record<Campaign["state"], [string, string]> = {
  drafting: ["drafting", ""],
  discovering: ["discovering", " tag--live"],
  negotiating: ["negotiating", " tag--live"],
  awaiting_approval: ["needs you", " tag--live"],
  running: ["running", " tag--good"],
  closed: ["closed", ""],
};

function settled(c: Campaign) {
  const rows = c.creators.filter((x) => x.priceMinor !== null);
  const spend = rows.reduce((s, x) => s + (x.priceMinor as bigint), 0n);
  const conv = rows.reduce((s, x) => s + x.conversions, 0);
  return { spend, conv, cpa: costPerConversionMinor(spend, conv), deals: rows.length };
}

export default function Campaigns() {
  const waiting = CAMPAIGNS.filter((c) => c.state === "awaiting_approval").length;

  return (
    <Shell>
      <div className="bar">
        <span className="bar__title">Campaigns</span>
        <div className="bar__actions">
          <a className="btn" href="/campaigns/new" style={{ height: "var(--control-s)", fontSize: "var(--t-xs)" }}>
            New campaign
          </a>
        </div>
      </div>

      <div className="pane__body">
        <div className="pane__pad">
          <h1 className="pane__h">
            {CAMPAIGNS.length} campaign{CAMPAIGNS.length === 1 ? "" : "s"}
            {waiting > 0 && `, ${waiting} waiting on you`}
          </h1>
          <p className="pane__lede">
            Each row is what the agent bought and what it cost per customer. The declines are on the
            row too &mdash; the ratio is what says whether a brief was priced right.
          </p>

          <div className="list">
            {CAMPAIGNS.map((c) => {
              const s = settled(c);
              const dead = c.notShown.over_ceiling + c.notShown.refused + c.notShown.no_reply;
              return (
                <a className="list__row" key={c.id} href={`/campaigns/${c.id}`}>
                  <div style={{ minWidth: 0 }}>
                    <div className="list__name">
                      {c.name}
                      <span className={`tag${STATE[c.state][1]}`}>{STATE[c.state][0]}</span>
                    </div>
                    <div className="list__meta">
                      {s.deals} deal{s.deals === 1 ? "" : "s"} · {s.conv} projected ·{" "}
                      {c.conversionDef} · {dead} went nowhere · {c.notShown.declined} declined
                      before contact
                    </div>
                  </div>
                  <div>
                    <div className="display" style={{ fontSize: "var(--t-lg)", lineHeight: 1.1, textAlign: "right" }}>
                      {s.cpa === null ? "—" : formatAmount(s.cpa)}
                    </div>
                    <div className="list__sub">
                      {formatAmount(s.spend)} of {formatAmount(c.budgetMinor)}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </Shell>
  );
}
