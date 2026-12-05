import { formatAmount } from "@scout/shared";
import { campaign } from "@/lib/demo";

/** What was bought, and whether it exists yet. */
export default async function Posts({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = campaign(id);
  const posts = (c?.creators ?? []).filter((x) => x.priceMinor !== null && x.deliveries > 0);

  if (posts.length === 0) return <p className="empty">Nothing delivered yet.</p>;

  return (
    <div className="sheet">
      {posts.map((x) => (
        <div className="q" key={x.hash}>
          <div style={{ minWidth: 0 }}>
            <div className="q__name">{x.handle}</div>
            <div className="q__sub">{x.lastPosts[0]?.at ?? "—"}</div>
          </div>
          <div>
            <div className="q__fig">{formatAmount(x.priceMinor as bigint).replace(" USDC", "")}</div>
            <div className="q__cap">{x.deliveries} delivered</div>
          </div>
          <span className="tag tag--good">verified</span>
        </div>
      ))}
    </div>
  );
}
