import { costPerConversionMinor, formatAmount } from "@scout/shared";
import { campaign } from "@/lib/demo";

/** Every quote waiting on a decision. One line each. */
export default async function Quotes({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = campaign(id);
  const quotes = (c?.creators ?? []).filter((x) => x.priceMinor !== null);

  if (quotes.length === 0) return <p className="empty">No quotes yet.</p>;

  return (
    <div className="sheet">
      {quotes.map((x) => {
        const price = x.priceMinor as bigint;
        const cpa = costPerConversionMinor(price, x.conversions);
        return (
          <a className="q" key={x.hash} href={`/campaigns/${id}/quotes/${x.hash}`}>
            <div style={{ minWidth: 0 }}>
              <div className="q__name">{x.handle}</div>
              <div className="q__sub">{x.followers.toLocaleString()} followers</div>
            </div>
            <div>
              <div className="q__fig">{formatAmount(price).replace(" USDC", "")}</div>
              <div className="q__cap">{cpa === null ? "—" : formatAmount(cpa).replace(" USDC", "")} / signup</div>
            </div>
            <span className={`tag${x.dealState === "settled" ? " tag--good" : " tag--live"}`}>{x.dealState}</span>
          </a>
        );
      })}
    </div>
  );
}
