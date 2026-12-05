import { Shell } from "@/components/Shell";
import { Tabs } from "@/components/Tabs";
import { campaign } from "@/lib/demo";

export default async function CampaignLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const c = campaign(id);
  const quotes = c?.creators.filter((x) => x.priceMinor !== null).length ?? 0;
  const posts = c?.creators.filter((x) => x.deliveries > 0 && x.priceMinor !== null).length ?? 0;

  return (
    <Shell>
      <div className="bar">
        <span className="bar__title">{c?.name ?? (id === "new" ? "New campaign" : id)}</span>
        {c && <span className="bar__note">Worked example · figures are illustrative</span>}
      </div>
      {id !== "new" && <Tabs id={id} counts={{ quotes, posts }} />}
      <div className="pane__body" style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
        {children}
      </div>
    </Shell>
  );
}
