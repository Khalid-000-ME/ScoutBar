import { Shell } from "@/components/Shell";
import { Live } from "@/components/Live";

export const dynamic = "force-dynamic";

export default function LivePage() {
  return (
    <Shell>
      <div className="bar">
        <span className="bar__title">Live</span>
        <span className="bar__sub">Hedera testnet · real transactions</span>
      </div>
      <div className="pane__body">
        <Live />
      </div>
    </Shell>
  );
}
