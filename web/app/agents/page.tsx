import type { Metadata } from "next";
import { BRAND } from "@scout/shared";
import { Mark } from "@/components/Beacon";

export const metadata: Metadata = {
  title: "Scout Bar — the agents",
  description: "A lead agent and its team: who does what, what a model decides and what rules decide.",
};

/**
 * The agent system, on one page: the team, how a run unfolds, what happens
 * after it, and the rules no agent can break. Every claim here is a file in
 * the repository, linked.
 */

const SRC = (path: string) => `${BRAND.repo}/blob/main/${path}`;

const AGENTS: {
  n: string;
  name: string;
  kind: "model" | "rules" | "model + rules";
  job: string;
  gets: string;
  gives: string;
  never: string;
  file: string;
}[] = [
  {
    n: "00",
    name: "Lead",
    kind: "model",
    job: "Runs the campaign. Reads the brief, decides which specialist acts next, and calls it as a tool.",
    gets: "The brief, and each tool's result",
    gives: "Tool calls: scout_creators, price_shortlist, negotiate, hand_to_business",
    never: "Sets a price. A tool called out of order refuses and says why",
    file: "web/lib/agents/orchestrator.ts",
  },
  {
    n: "01",
    name: "Scout",
    kind: "model",
    job: "Finds creators on Bluesky by topic, reads their recent posts, and scores how well each audience fits.",
    gets: "The product, and each creator's profile and posts",
    gives: "A fit score (0–100) and a conversion range per creator",
    never: "Sees the budget or the margin, or names a number in dollars",
    file: "web/lib/agents/discover.ts",
  },
  {
    n: "02",
    name: "Pricer",
    kind: "rules",
    job: "Turns fit, reach and conversion into each creator's price ceiling, and timestamps the projection on Hedera.",
    gets: "Fit, followers, reach, conversion range, the brief's value and margin",
    gives: "A ceiling and an opening offer, published to Hedera Consensus Service",
    never: "Uses a model. It is arithmetic anyone can rerun",
    file: "packages/shared/src/price.ts",
  },
  {
    n: "03",
    name: "Negotiator",
    kind: "model + rules",
    job: "Negotiates with every priced creator at once, up to six turns each.",
    gets: "The opening offer, the ceiling, and the creator's replies",
    gives: "An agreed price, or a walk-away, refusal or no reply",
    never: "Lets the model pick a number. Fixed concession rules set every offer; the model only writes the words",
    file: "web/lib/agents/concede.ts",
  },
  {
    n: "04",
    name: "Closer",
    kind: "rules",
    job: "Ranks agreed deals by cost per projected customer and keeps the slate inside the budget, fee included.",
    gets: "Every agreed deal",
    gives: "The slate, handed to the business",
    never: "Moves money. Approving is the business's step",
    file: "web/lib/agents/orchestrator.ts",
  },
  {
    n: "05",
    name: "Delivery agent",
    kind: "model + rules",
    job: "After escrow, finds the creator's post, checks it, records its hash on chain and releases the escrow.",
    gets: "The deal, the escrow time, and the creator's feed",
    gives: "markDelivered and settle on Hedera, and the creator account's balance before and after",
    never: "Accepts a post by someone else, one that misses the product, or one older than the escrow",
    file: "web/app/api/delivery/route.ts",
  },
];

const RUN = [
  ["You", "“We sell a Postgres backup tool, a signup is worth $5. Budget $20.”", "Intake reads the brief; the ceiling per signup is fixed before anything else runs."],
  ["Lead → Scout", "scout_creators", "Search terms from the product, then live Bluesky accounts, scored in parallel."],
  ["Lead → Pricer", "price_shortlist", "A ceiling per creator; each projection published to Hedera before any deal exists."],
  ["Lead → Negotiator", "negotiate", "Every creator at once. Opens low, concedes by rule, walks away above the ceiling."],
  ["Lead → Closer", "hand_to_business", "Cheapest per projected customer first, until the budget is spent."],
  ["You", "Approve & escrow", "A governed request on Bloxchain, then quote, approve and escrow on Hedera."],
  ["Delivery agent", "deliver · settle", "Post found and checked, hash on chain, creator paid, fee taken."],
];

const RULES = [
  ["No model sets a price", "Ceilings are arithmetic; offers come from concession rules. The model judges fit and writes words."],
  ["Nothing is paid above the ceiling", "The rules cannot name a higher number, and the escrow contract reverts with AboveCeiling if anything tries."],
  ["The agent cannot approve its own deal", "It holds no key on the business's Bloxchain Account; a request it signs is refused with SignerNotAuthorized."],
  ["No money moves without delivery", "Escrow releases only after the post is checked. No post by the deadline, a full refund."],
  ["Simulated is labelled simulated", "Creators are not contacted in the demo; their replies and posts come from a creator agent, and every screen says so."],
];

export default function AgentsPage() {
  return (
    <div className="land">
      <header className="land__nav">
        <a href="/" className="land__brand">
          <Mark size={22} /> <span className="wordmark">Scout Bar</span>
        </a>
        <nav>
          <a href="/agents">Agents</a>
          <a href="/chain">On chain</a>
          <a href={BRAND.repo} target="_blank" rel="noreferrer">GitHub</a>
          <a className="btn" href="/campaigns/new">Open the app</a>
        </nav>
      </header>

      <section className="lx ag-hero">
        <p className="land__eye">The agent system</p>
        <h1>A lead, five specialists, and rules they cannot break.</h1>
        <p className="lx__sub">
          Models do what models are good at: reading an audience, writing a message, deciding what to do next. Everything that
          touches money is decided by rules in code, and enforced again on chain.
        </p>
      </section>

      <section className="lx">
        <div className="lx__panel ag-map">
          <AgentMap />
        </div>
      </section>

      <section className="lx">
        <div className="lx__head">
          <p className="land__eye">The team</p>
          <h2>Who does what.</h2>
          <p className="lx__sub">Each agent has one job, a clear input and output, and one thing it is never allowed to do.</p>
        </div>
        <div className="ag-grid">
          {AGENTS.map((a) => (
            <article key={a.name} className={`ag-card${a.name === "Lead" ? " ag-card--lead" : ""}`}>
              <div className="ag-card__top">
                <span className="mono">{a.n}</span>
                <span className={`lx-tag${a.kind === "rules" ? " lx-tag--rules" : ""}`}>{a.kind}</span>
              </div>
              <h3>{a.name}</h3>
              <p className="ag-card__job">{a.job}</p>
              <dl>
                <dt>Gets</dt>
                <dd>{a.gets}</dd>
                <dt>Gives</dt>
                <dd>{a.gives}</dd>
                <dt>Never</dt>
                <dd>{a.never}</dd>
              </dl>
              <a className="ag-card__file mono" href={SRC(a.file)} target="_blank" rel="noreferrer">
                {a.file} ↗
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className="lx">
        <div className="lx__head">
          <p className="land__eye">One run</p>
          <h2>From a sentence to a paid creator.</h2>
          <p className="lx__sub">The lead calls each tool in turn. If it asks for a step out of order, the tool refuses and tells it what is missing.</p>
        </div>
        <ol className="ag-run">
          {RUN.map(([who, what, why], i) => (
            <li key={i}>
              <span className="ag-run__n mono">{String(i + 1).padStart(2, "0")}</span>
              <span className="ag-run__who">{who}</span>
              <span className="ag-run__what mono">{what}</span>
              <span className="ag-run__why">{why}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="lx">
        <div className="lx__head">
          <p className="land__eye">After the run</p>
          <h2>The conversation keeps going.</h2>
          <p className="lx__sub">A failed run is a starting point. Talk to the lead and it changes the brief and runs the team again.</p>
        </div>
        <div className="ag-talk">
          {[
            ["raise the budget to 20 and try again", "Budget updated to $20. Running the agents again.", "changes the brief, starts run 2"],
            ["what if a signup is worth $5?", "Value updated to $5; the ceiling is now $2.00 per signup.", "numbers you type always win over the model's reading"],
            ["why did it fail?", "One deal was agreed, but with the 15% fee it did not fit the $3 budget.", "answered from the run's own log"],
          ].map(([you, lead, note]) => (
            <div key={you} className="ag-talk__row">
              <p className="ag-talk__you">{you}</p>
              <p className="ag-talk__lead">{lead}</p>
              <span className="mono">{note}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="lx">
        <div className="lx__head">
          <p className="land__eye">Guardrails</p>
          <h2>What no agent can do.</h2>
          <p className="lx__sub">Each rule is held in code, and the ones about money are held again by a contract.</p>
        </div>
        <div className="ag-rules">
          {RULES.map(([k, v]) => (
            <div key={k}>
              <b>{k}</b>
              <p>{v}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="land__end">
        <h2>Watch the team work.</h2>
        <a className="btn btn--lg" href="/campaigns/new">Start a campaign</a>
      </section>
    </div>
  );
}

/** The orchestration, drawn: the lead in the middle, the team below, the counterparts and the chain to the side. */
function AgentMap() {
  const ink = "#111418";
  const sub = "#5b636e";
  const line = "#d9dce1";
  const team: [string, string][] = [
    ["Scout", "model"],
    ["Pricer", "rules"],
    ["Negotiator", "rules + words"],
    ["Closer", "rules"],
  ];
  const tx = (i: number) => 60 + i * 230;
  const box = (x: number, y: number, w: number, h: number, t: string, s: string, dark = false, dashed = false) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={14} fill={dark ? ink : "#fff"} stroke={dark ? ink : dashed ? "#9aa1ab" : line} strokeWidth={1.5} strokeDasharray={dashed ? "6 5" : undefined} />
      <text x={x + w / 2} y={y + h / 2 - 2} textAnchor="middle" fontSize={w > 400 ? 17 : 20} fontFamily="var(--font-body)" fill={dark ? "#fff" : ink}>{t}</text>
      <text x={x + w / 2} y={y + h / 2 + 20} textAnchor="middle" fontSize={12} fontFamily="var(--font-mono)" fill={dark ? "#c9ccd1" : sub}>{s}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 1000 470" className="dia" role="img" aria-label="The lead agent calls the Scout, Pricer, Negotiator and Closer; the Negotiator talks to a simulated creator; after approval the delivery agent releases the escrow.">
      <defs>
        <marker id="am" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" fill={ink} />
        </marker>
        <marker id="amg" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" fill="#9aa1ab" />
        </marker>
      </defs>
      {box(20, 10, 200, 76, "You", "brief · approval")}
      <path d="M220 48 H368" stroke={ink} strokeWidth={1.5} markerEnd="url(#am)" />
      {box(372, 6, 256, 84, "Lead agent", "plans · calls tools", true)}
      {team.map(([t, s], i) => (
        <g key={t}>
          <path d={`M500 90 V128 H${tx(i) + 95} V168`} fill="none" stroke={ink} strokeWidth={1.5} markerEnd="url(#am)" />
          {box(tx(i), 172, 190, 78, t, s)}
        </g>
      ))}
      <path d={`M${tx(2) + 95} 250 V298`} stroke="#9aa1ab" strokeWidth={1.5} strokeDasharray="5 4" markerEnd="url(#amg)" markerStart="url(#amg)" />
      {box(tx(2), 302, 190, 70, "Creator agent", "simulated counterpart", false, true)}
      <path d={`M${tx(3) + 95} 250 V298`} stroke={ink} strokeWidth={1.5} markerEnd="url(#am)" />
      {box(tx(3), 302, 190, 70, "Slate", "to you for approval")}
      <path d={`M${tx(0) + 95} 250 V298`} stroke={ink} strokeWidth={1.5} markerEnd="url(#am)" />
      {box(tx(0), 302, 190, 70, "Bluesky", "live discovery")}
      <path d={`M${tx(1) + 95} 250 V298`} stroke={ink} strokeWidth={1.5} markerEnd="url(#am)" />
      {box(tx(1), 302, 190, 70, "Hedera HCS", "projection timestamped")}
      <path d={`M${tx(3) + 95} 372 V392`} fill="none" stroke={ink} strokeWidth={1.5} markerEnd="url(#am)" />
      {box(tx(0), 396, tx(3) + 190 - tx(0), 66, "You approve (Bloxchain)  →  USDC escrow (Hedera)  →  Delivery agent pays", "governed request · locked until the post is checked · hash on chain", true)}
    </svg>
  );
}
