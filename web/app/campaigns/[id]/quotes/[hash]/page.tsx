import { commissionMinor, costPerConversionMinor, formatAmount } from "@scout/shared";
import { ApproveDeal } from "@/components/ApproveDeal";
import { campaign, creator, FEE_BPS } from "@/lib/demo";

/**
 * One decision, on one screen.
 *
 * Who, what it buys, what it costs, what Scout Bar takes, and the button. The
 * reasoning behind the number lives one click away on the creator's own
 * page; a person deciding whether to spend $68 does not need the derivation
 * in front of them, and putting it there is what made the old screen a wall.
 */
export default async function Quote({ params }: { params: Promise<{ id: string; hash: string }> }) {
  const { id, hash } = await params;
  const found = creator(hash);
  const c = campaign(id);
  if (!found || !c) return <p className="empty">No such quote.</p>;

  const x = found.creator;
  const price = x.priceMinor as bigint;
  const cpa = costPerConversionMinor(price, x.conversions);
  const noun = c.conversionDef.replace(/^an? /, "");

  return (
    <div className="sheet">
      <h1 className="sheet__h">{x.handle}</h1>

      <div className="card">
        <div className="card__h">
          <span>The deal</span>
          <span className="tag tag--live">{x.dealState}</span>
        </div>
        <div className="kv">
        <div>
          <span className="kv__k">Price</span>
          <span className="kv__v">{formatAmount(price).replace(" USDC", "")}</span>
        </div>
        <div>
          <span className="kv__k">Ceiling</span>
          <span className="kv__v">{formatAmount(x.ceilingMinor).replace(" USDC", "")}</span>
        </div>
        <div>
          <span className="kv__k">Signups</span>
          <span className="kv__v">{x.conversions}</span>
        </div>
        <div>
          <span className="kv__k">Each</span>
          <span className="kv__v" style={{ color: "var(--refund)" }}>
            {cpa === null ? "—" : formatAmount(cpa).replace(" USDC", "")}
          </span>
        </div>
        <div>
          <span className="kv__k">Scout Bar takes</span>
          <span className="kv__v">{formatAmount(commissionMinor(price, FEE_BPS)).replace(" USDC", "")}</span>
        </div>
        </div>
      </div>

      <div className="card">
        <div className="card__h">
          <span>The assessment</span>
          <span>{x.followers.toLocaleString()} followers</span>
        </div>
        <div className="kv">
        <div>
          <span className="kv__k">Reach</span>
          <span className="kv__v">{(x.reachRate * 100).toFixed(1)}%</span>
        </div>
        <div>
          <span className="kv__k">Fit</span>
          <span className="kv__v">{x.fit}/100</span>
        </div>
        <div>
          <span className="kv__k">Conversion</span>
          <span className="kv__v">{(x.convRate.mid * 100).toFixed(1)}%</span>
        </div>
        <div>
          <span className="kv__k">Confidence</span>
          <span className="kv__v">{x.confidence}</span>
        </div>
        <div>
          <span className="kv__k">Turns</span>
          <span className="kv__v">{x.turns}</span>
        </div>
        </div>
      </div>

      <ApproveDeal priceUsd={Number(price) / 1e6} ceilingUsd={Number(x.ceilingMinor) / 1e6} />

      <p className="act__note" style={{ marginTop: "var(--s-6)" }}>
        <a className="link-underline" href={`/creators/${hash}`}>
          How this price was computed
        </a>
      </p>
    </div>
  );
}
