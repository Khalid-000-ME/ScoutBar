import { BRAND } from "@scout/shared";
import { Mark } from "@/components/Beacon";
import { proofs } from "@/lib/onchain";
import { FlowDemo } from "@/components/FlowDemo";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The landing page, in the order the idea is understood:
 *
 *   the promise → how it works → the difference → the agents → the guardrails → the proof → start
 *
 * One point per section and nothing that has to be read twice.
 */

const TODAY: [string, string][] = [
  ["Priced on", "followers"],
  ["Paid", "up front"],
  ["Cost per customer", "unknown"],
  ["If the post never runs", "money gone"],
];

const US: [string, string][] = [
  ["Priced on", "what a customer is worth"],
  ["Paid", "from escrow, on delivery"],
  ["Cost per customer", "capped before the first message"],
  ["If the post never runs", "automatic refund"],
];

const TEAM: [string, string, string][] = [
  ["Lead", "model", "Plans the run and calls each specialist as a tool, in order."],
  ["Scout", "model", "Finds creators on Bluesky and scores how well each audience fits."],
  ["Pricer", "rules", "Turns fit into a hard price ceiling. Arithmetic, never a model."],
  ["Negotiator", "rules", "Up to six turns, every number from fixed concession rules."],
  ["Closer", "rules", "Keeps the slate inside the budget and hands it to the business."],
];

const GUARDS = [
  {
    name: "Review before settle",
    what: "Every approval is a governed request: the agent drafts, the business signs, a relay submits. The agent holds no key.",
    chain: "Bloxchain · Sepolia",
    logo: "/brands/bloxchain.png",
    h: 34,
    links: [["governed Account", "https://sepolia.etherscan.io/address/0xa6352F8a341A750CaCCB39345B0CF3d13c471dd3"]],
  },
  {
    name: "Escrow in USDC",
    what: "The price and the 15% fee wait in the contract until the post is checked. Anything above the ceiling reverts.",
    chain: "Hedera testnet",
    logo: "/brands/hedera.svg",
    h: 24,
    links: [["escrow contract", "https://hashscan.io/testnet/contract/0xf9f824931bdc7e30d0ff9bad49861b55c8259d0e"]],
  },
  {
    name: "A public record",
    what: "Every projection is timestamped on Hedera Consensus Service before any deal. scoutbar.eth points to all of it.",
    chain: "HCS · ENS",
    logo: "/brands/ens.svg",
    h: 24,
    links: [
      ["projections topic", "https://hashscan.io/testnet/topic/0.0.11753928"],
      ["scoutbar.eth", "https://sepolia.app.ens.domains/scoutbar.eth"],
    ],
  },
];

/** The allowed and rejected actions from `npm run blox:demo`, read from the deployment record. */
function bloxDemo(): [string, string, string, boolean][] | null {
  try {
    const d = JSON.parse(readFileSync(join(process.cwd(), "..", "deployments", "sepolia.bloxchain.json"), "utf8")).demo;
    if (!d) return null;
    return [
      ["Business-signed, allowlisted action", "allowed", d.allowed.tx, true],
      ["The agent signs it itself", "rejected", d.rejectedAgentSigner.tx, false],
      ["Token not on the allowlist", "rejected", d.rejectedTarget.tx, false],
    ];
  } catch {
    return null;
  }
}

function Head({ eye, title, sub }: { eye: string; title: string; sub: string }) {
  return (
    <div className="lx__head">
      <p className="land__eye">{eye}</p>
      <h2>{title}</h2>
      <p className="lx__sub">{sub}</p>
    </div>
  );
}

export default function Home() {
  const proof = proofs().find((p) => !p.superseded && p.chainId === 296);
  const deal = proof?.deals[0];
  const blox = bloxDemo();
  const shown = deal?.steps.filter((s) => ["quote", "approve", "escrow", "delivered", "settle"].includes(s.step)) ?? [];

  return (
    <div className="land">
      <header className="land__nav">
        <a href="/" className="land__brand">
          <Mark size={22} /> <span className="wordmark">Scout Bar</span>
        </a>
        <nav>
          <a href="/deck">Pitch deck</a>
          <a href="/chain">On chain</a>
          <a href="/funds">Funds</a>
          <a href="/runs">Runs</a>
          <a href={BRAND.repo} target="_blank" rel="noreferrer">GitHub</a>
          <a className="btn" href="/campaigns/new">Open the app</a>
        </nav>
      </header>

      <section className="land__hero">
        <h1>
          Brand promos priced in <em>cost-per-signup</em>.
        </h1>
        <p className="land__tag">The agent negotiates. You approve the payment in USDC.</p>
        <div className="land__cta">
          <a className="btn btn--lg" href="/campaigns/new">Start a campaign</a>
        </div>
        {/* Official logo files only, from /public/brands. Never redrawn. */}
        <div className="land__built">
          <span>Built on</span>
          <img src="/brands/hedera.svg" alt="Hedera" height={26} />
          <img src="/brands/ens.svg" alt="ENS" height={26} />
          <img src="/brands/bloxchain.png" alt="Bloxchain" height={44} style={{ margin: "-9px 0" }} />
        </div>
      </section>

      <section className="lx lx--flow">
        <Head eye="How it works" title="From a sentence to a settled deal." sub="The agents do the finding and the haggling. Only the business can release money." />
        <div className="lx__panel">
          <FlowDemo />
        </div>
      </section>

      <section className="lx">
        <Head eye="The difference" title="Priced by what a post brings you." sub="Brands buy reach and hope for customers. Scout Bar starts from what one customer is worth." />
        <div className="lx-vs">
          <div className="lx-vs__col">
            <span className="lx-vs__label">Today</span>
            {TODAY.map(([k, v]) => (
              <div className="lx-vs__row" key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <div className="lx-vs__col lx-vs__col--us">
            <span className="lx-vs__label">With Scout Bar</span>
            {US.map(([k, v]) => (
              <div className="lx-vs__row" key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
        </div>
        <p className="lx__formula mono">ceiling = projected signups × value per signup × (1 − share you keep)</p>
      </section>

      <section className="lx">
        <Head eye="The agents" title="A team, run by a lead." sub="Models judge fit and write the messages. Every price comes from rules in code." />
        <div className="lx-team">
          {TEAM.map(([name, kind, what], i) => (
            <div className={`lx-team__card${i === 0 ? " lx-team__card--lead" : ""}`} key={name}>
              <span className="lx-team__n mono">{String(i + 1).padStart(2, "0")}</span>
              <b>{name}</b>
              <span className={`lx-tag${kind === "rules" ? " lx-tag--rules" : ""}`}>{kind}</span>
              <p>{what}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="lx">
        <Head eye="Guardrails" title="Enforced on chain, not promised." sub="Three independent records, each one a link away." />
        <div className="lx-guard">
          {GUARDS.map((g) => (
            <div className="lx-guard__card" key={g.name}>
              <div className="lx-guard__top">
                <img src={g.logo} alt="" height={g.h} />
                <span className="mono">{g.chain}</span>
              </div>
              <b>{g.name}</b>
              <p>{g.what}</p>
              <span className="lx-guard__links">
                {g.links.map(([label, href]) => (
                  <a key={href} className="lx-guard__go mono" href={href} target="_blank" rel="noreferrer">
                    {label} ↗
                  </a>
                ))}
              </span>
            </div>
          ))}
        </div>
      </section>

      {deal && proof?.explorer && (
        <section className="lx">
          <Head eye="Proof" title="Real transactions, on testnet." sub="One deal settled in Circle USDC on Hedera, and the governed Account allowing and refusing on Sepolia." />
          <div className="lx-proof">
            <div className="lx-proof__card">
              <span className="lx-proof__h">PromoDeal escrow · Hedera</span>
              {shown.map((s) => (
                <a key={s.txHash} href={`${proof.explorer}/transaction/${s.txHash}`} target="_blank" rel="noreferrer">
                  <b>{s.step}</b>
                  <span>{s.what}</span>
                  <span className="mono">{s.txHash.slice(0, 8)}…</span>
                </a>
              ))}
            </div>
            {blox && (
              <div className="lx-proof__card">
                <span className="lx-proof__h">Bloxchain governed Account · Sepolia</span>
                {blox.map(([label, result, hash, ok]) => (
                  <a key={hash} href={`https://sepolia.etherscan.io/tx/${hash}`} target="_blank" rel="noreferrer">
                    <b className={ok ? "is-ok" : "is-no"}>{result}</b>
                    <span>{label}</span>
                    <span className="mono">{hash.slice(0, 8)}…</span>
                  </a>
                ))}
              </div>
            )}
          </div>
          <p className="lx__fee">Scout Bar earns a flat 15%, paid by the escrow at settlement. Nothing if nothing is delivered.</p>
        </section>
      )}

      <section className="land__end">
        <h2>Pay for customers, not followers.</h2>
        <a className="btn btn--lg" href="/campaigns/new">Start a campaign</a>
      </section>
    </div>
  );
}
