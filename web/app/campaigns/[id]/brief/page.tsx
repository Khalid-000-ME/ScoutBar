import { formatAmount } from "@scout/shared";
import { Funding } from "@/components/Funding";
import { campaign } from "@/lib/demo";

/** The two numbers everything downstream is computed from. */
export default async function Brief({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = campaign(id);
  if (!c) return <p className="empty">No such campaign.</p>;

  return (
    <div className="sheet">
      <div className="card">
        <div className="card__h">
          <span>The brief</span>
        </div>
        <div className="kv">
        <div>
          <span className="kv__k">A conversion</span>
          <span className="kv__v" style={{ fontSize: "var(--t-sm)" }}>
            {c.conversionDef}
          </span>
        </div>
        <div>
          <span className="kv__k">Worth</span>
          <span className="kv__v">{formatAmount(c.valuePerConversionMinor).replace(" USDC", "")}</span>
        </div>
        <div>
          <span className="kv__k">Margin kept</span>
          <span className="kv__v">{c.targetMarginBps / 100}%</span>
        </div>
        <div>
          <span className="kv__k">Budget</span>
          <span className="kv__v">{formatAmount(c.budgetMinor).replace(" USDC", "")}</span>
        </div>
        <div>
          <span className="kv__k">Deadline</span>
          <span className="kv__v" style={{ fontSize: "var(--t-sm)" }}>
            {c.deadline}
          </span>
        </div>
        </div>
      </div>

      <div className="card" style={{ padding: "var(--s-5)" }}>
        <span className="kv__k">Funding</span>
        <Funding mode={c.fundingMode} capUsd={Number(c.autoCapMinor) / 1e6} />
      </div>

      <div className="card">
        <div className="card__h">
          <span>What happened</span>
        </div>
        <div className="kv">
        <div>
          <span className="kv__k">Assessed</span>
          <span className="kv__v">101</span>
        </div>
        <div>
          <span className="kv__k">Negotiated</span>
          <span className="kv__v">40</span>
        </div>
        <div>
          <span className="kv__k">Over ceiling</span>
          <span className="kv__v" style={{ color: "var(--forfeit)" }}>
            {c.notShown.over_ceiling}
          </span>
        </div>
        <div>
          <span className="kv__k">Refused</span>
          <span className="kv__v">{c.notShown.refused}</span>
        </div>
        <div>
          <span className="kv__k">No reply</span>
          <span className="kv__v">{c.notShown.no_reply}</span>
        </div>
        </div>
      </div>
    </div>
  );
}
