import { Chat } from "@/components/Chat";
import { LiveCampaign } from "@/components/LiveCampaign";
import { campaign } from "@/lib/demo";

/** The conversation, and nothing else on the screen. */
export default async function CampaignChat({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = campaign(id);
  const isNew = id === "new";

  const View = isNew ? LiveCampaign : Chat;
  return (
    <View
      initial={c?.messages ?? []}
      placeholder={isNew ? "What do you sell, and what is one customer worth?" : "Reply"}
      greeting={isNew ? { title: "What should the agent buy?", sub: "Describe the product and what a customer is worth." } : undefined}
      seeds={isNew ? ["A devtool for backend engineers", "A signup is worth $8", "$1,500 by the 20th"] : []}
      intake={isNew}
    />
  );
}
