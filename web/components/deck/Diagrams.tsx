/**
 * One diagram per slide.
 *
 * Plain SVG, black and white. No example figures: every number on a slide is
 * one a judge can check in the code or on chain (the 15% fee, the six-turn
 * cap, the contract's errors). Everything else is shown as the mechanism.
 */

const C = {
  ink: "#111418",
  sub: "#5b636e",
  faint: "#9aa1ab",
  line: "#d9dce1",
  fill: "#f2f3f5",
  red: "#c4321f",
};

const F = {
  body: "var(--font-body)",
  mono: "var(--font-mono)",
};

function Svg({ h, children }: { h: number; children: React.ReactNode }) {
  return (
    <svg className="dia" viewBox={`0 0 1000 ${h}`} role="img" preserveAspectRatio="xMidYMid meet">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" fill={C.ink} />
        </marker>
        <marker id="arrS" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" fill={C.faint} />
        </marker>
      </defs>
      {children}
    </svg>
  );
}

function Box({
  x, y, w, h, title, sub, dark, dashed,
}: { x: number; y: number; w: number; h: number; title: string; sub?: string; dark?: boolean; dashed?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={h} rx={10} fill={dark ? C.ink : "#fff"} stroke={dark ? C.ink : C.line} strokeWidth={1.5} strokeDasharray={dashed ? "6 5" : undefined} />
      <text x={w / 2} y={sub ? h / 2 - 4 : h / 2 + 7} textAnchor="middle" fontFamily={F.body} fontSize={20} fill={dark ? "#fff" : C.ink}>{title}</text>
      {sub && (
        <text x={w / 2} y={h / 2 + 20} textAnchor="middle" fontFamily={F.mono} fontSize={13} fill={dark ? "#c9ccd1" : C.sub}>{sub}</text>
      )}
    </g>
  );
}

/* 1 - The problem: the price is set at the wide end, the value arrives at the narrow end. */
function Problem() {
  const rows = [
    { k: "Followers", w: 560, note: "what the post is priced on", hot: true },
    { k: "Saw the post", w: 280, note: "a fraction of them" },
    { k: "Became customers", w: 70, note: "what the brand wanted" },
  ];
  return (
    <Svg h={300}>
      {rows.map((r, i) => {
        const y = 20 + i * 92;
        return (
          <g key={r.k}>
            <text x={0} y={y + 38} fontFamily={F.body} fontSize={18} fill={C.sub}>{r.k}</text>
            <rect x={200} y={y + 8} width={r.w} height={46} rx={6} fill={i === 0 ? C.faint : i === 1 ? C.line : C.ink} />
            <text x={200 + r.w + 16} y={y + 38} fontFamily={F.mono} fontSize={15} fill={r.hot ? C.red : C.sub}>{r.note}</text>
          </g>
        );
      })}
    </Svg>
  );
}

/** Which sponsor technology each step uses. Official marks from /public/brands only. */
const SPONSORS = [
  { step: 1, logo: "/brands/hedera.svg", size: 22, name: "Hedera Consensus Service", use: "Every projection timestamped before any deal" },
  { step: 3, logo: "/brands/bloxchain.png", size: 34, name: "Bloxchain", use: "Governed Account: you sign, the agent holds no key" },
  { step: 4, logo: "/brands/hedera.svg", size: 22, name: "Hedera · Circle USDC", use: "Escrow contract holds the money until delivery" },
  { step: 6, logo: "/brands/ens.svg", size: 22, name: "ENS · scoutbar.eth", use: "Public records and creator rate cards" },
];

/* The app, end to end: the path one campaign takes, in the order it happens. */
function Flow() {
  const steps = [
    { t: "Brief", s: "you, in chat", d: "product + value per signup" },
    { t: "Agents", s: "lead + team", d: "find creators, price, negotiate" },
    { t: "Slate", s: "under ceiling", d: "deals inside your budget" },
    { t: "Approve", s: "your signature", d: "agent holds no key" },
    { t: "Escrow", s: "USDC locked", d: "price + 15% fee" },
    { t: "Deliver", s: "delivery agent", d: "post checked, hash on chain" },
    { t: "Paid", s: "creator account", d: "fee taken, same tx" },
  ];
  const w = 124;
  const gap = (1000 - steps.length * w) / (steps.length - 1);
  const x = (i: number) => i * (w + gap);
  const logoFor = (i: number) => SPONSORS.find((sp) => sp.step === i);
  const cw = 232;
  const cg = (1000 - 4 * cw) / 3;
  return (
    <Svg h={376}>
      {steps.map((st, i) => {
        const dark = i === 1 || i === 4;
        const sp = logoFor(i);
        const cx = x(i) + w / 2;
        return (
          <g key={st.t}>
            {i > 0 && <path d={`M${x(i) - gap + 3} 86 H${x(i) - 5}`} stroke={C.ink} strokeWidth={1.5} markerEnd="url(#arr)" />}
            <circle cx={sp ? cx - 16 : cx} cy={18} r={13} fill={dark ? C.ink : "#fff"} stroke={C.ink} strokeWidth={1.2} />
            <text x={sp ? cx - 16 : cx} y={23} textAnchor="middle" fontFamily={F.mono} fontSize={12.5} fill={dark ? "#fff" : C.ink}>{i + 1}</text>
            {sp && <image href={sp.logo} x={cx + 16 - sp.size / 2} y={18 - sp.size / 2} width={sp.size} height={sp.size} />}
            <rect x={x(i)} y={46} width={w} height={80} rx={12} fill={dark ? C.ink : "#fff"} stroke={dark ? C.ink : C.line} strokeWidth={1.5} />
            <text x={cx} y={82} textAnchor="middle" fontFamily={F.body} fontSize={20} fill={dark ? "#fff" : C.ink}>{st.t}</text>
            <text x={cx} y={106} textAnchor="middle" fontFamily={F.mono} fontSize={11} fill={dark ? "#c9ccd1" : C.sub}>{st.s}</text>
            <foreignObject x={x(i) - 6} y={136} width={w + 12} height={48}>
              <div style={{ fontFamily: "var(--font-body)", fontSize: 13, lineHeight: 1.35, color: C.sub, textAlign: "center" }}>{st.d}</div>
            </foreignObject>
          </g>
        );
      })}

      <line x1={0} x2={1000} y1={204} y2={204} stroke={C.line} />
      <text x={0} y={228} fontFamily={F.mono} fontSize={11} fill={C.faint}>SPONSOR TECHNOLOGY, WHERE IT IS USED</text>
      {SPONSORS.map((sp, k) => {
        const left = k * (cw + cg);
        return (
          <g key={sp.name}>
            <rect x={left} y={240} width={cw} height={92} rx={12} fill={C.fill} />
            <image href={sp.logo} x={left + 16 + (22 - sp.size) / 2} y={255 + (22 - sp.size) / 2} width={sp.size} height={sp.size} />
            <text x={left + 48} y={271} fontFamily={F.body} fontSize={14} fill={C.ink}>{sp.name}</text>
            <foreignObject x={left + 16} y={284} width={cw - 28} height={42}>
              <div style={{ fontFamily: "var(--font-body)", fontSize: 12, lineHeight: 1.3, color: C.sub }}>{sp.use}</div>
            </foreignObject>
          </g>
        );
      })}
      <text x={500} y={366} textAnchor="middle" fontFamily={F.mono} fontSize={12.5} fill={C.red}>no step pays above the ceiling · no money moves without your signature</text>
    </Svg>
  );
}

/* 2 - The ceiling: three inputs, one hard limit out. */
function Ceiling() {
  const items = [
    { t: "Projected customers", s: "fit × reach × conversion" },
    { t: "Value per customer", s: "from the brief" },
    { t: "1 − share kept", s: "the business's margin" },
  ];
  return (
    <Svg h={250}>
      {items.map((it, i) => (
        <g key={it.t}>
          <Box x={i * 250} y={40} w={210} h={92} title={it.t} sub={it.s} />
          <text x={i * 250 + 230} y={96} textAnchor="middle" fontFamily={F.body} fontSize={28} fill={C.sub}>{i < 2 ? "×" : "="}</text>
        </g>
      ))}
      <Box x={750} y={40} w={250} h={92} title="Price ceiling" sub="fixed before any message" dark />
      <text x={0} y={200} fontFamily={F.mono} fontSize={15} fill={C.sub}>The model reads the audience. The ceiling is arithmetic, in code anyone can rerun.</text>
    </Svg>
  );
}

/* 3 - The agents: one lead, four specialists, the creator on the other side. */
function Agents() {
  const subs = [
    { t: "Scout", s: "model · scores fit" },
    { t: "Pricer", s: "rules · sets ceiling" },
    { t: "Negotiator", s: "rules + model words" },
    { t: "Closer", s: "rules · budget, hand-off" },
  ];
  const sx = (i: number) => i * 260;
  return (
    <Svg h={390}>
      <Box x={330} y={0} w={340} h={80} title="Lead agent" sub="orchestrates · calls each as a tool" dark />
      {subs.map((s, i) => (
        <g key={s.t}>
          <path d={`M500 80 V118 H${sx(i) + 110} V154`} fill="none" stroke={C.ink} strokeWidth={1.5} markerEnd="url(#arr)" />
          <Box x={sx(i)} y={160} w={220} h={84} title={s.t} sub={s.s} />
        </g>
      ))}
      <path d="M630 248 V290" fill="none" stroke={C.faint} strokeWidth={1.5} strokeDasharray="5 4" markerEnd="url(#arrS)" markerStart="url(#arrS)" />
      <Box x={520} y={296} w={220} h={70} title="Creator" sub="up to 6 turns each" dashed />
      <path d="M890 248 V290" fill="none" stroke={C.ink} strokeWidth={1.5} markerEnd="url(#arr)" />
      <Box x={780} y={296} w={220} h={70} title="Business approves" sub="Bloxchain, then escrow" />
    </Svg>
  );
}

/* 4 - The escrow: a sequence across the four parties. */
function Escrow() {
  const lanes = ["Business", "Scout Bar agent", "Escrow contract", "Creator"];
  const lx = (i: number) => 110 + i * 260;
  const steps: { from: number; to: number; text: string; money?: boolean }[] = [
    { from: 1, to: 2, text: "1 · quote, under the ceiling" },
    { from: 0, to: 2, text: "2 · approve (business only)" },
    { from: 0, to: 2, text: "3 · deposit price + 15% USDC", money: true },
    { from: 1, to: 2, text: "4 · post delivered" },
    { from: 2, to: 3, text: "5 · release the price", money: true },
    { from: 2, to: 1, text: "5 · the 15% fee", money: true },
  ];
  return (
    <Svg h={420}>
      {lanes.map((l, i) => (
        <g key={l}>
          <rect x={lx(i) - 95} y={0} width={190} height={46} rx={10} fill={i === 2 ? C.ink : C.fill} />
          <text x={lx(i)} y={29} fontFamily={F.body} fill={i === 2 ? "#fff" : C.ink} textAnchor="middle" fontSize={17}>{l}</text>
          <line x1={lx(i)} x2={lx(i)} y1={46} y2={410} stroke={i === 2 ? C.ink : C.line} strokeWidth={i === 2 ? 2 : 1.5} strokeDasharray={i === 2 ? undefined : "4 5"} />
        </g>
      ))}
      {steps.map((s, i) => {
        const y = 92 + i * 56;
        const dir = s.to > s.from ? 1 : -1;
        const x1 = lx(s.from) + dir * 6;
        const x2 = lx(s.to) - dir * 8;
        return (
          <g key={i}>
            <line x1={x1} x2={x2} y1={y} y2={y} stroke={s.money ? C.ink : C.faint} strokeWidth={s.money ? 3.5 : 2} strokeDasharray={s.money ? undefined : "7 5"} markerEnd={s.money ? "url(#arr)" : "url(#arrS)"} />
            <text x={(x1 + x2) / 2} y={y - 10} fontFamily={F.mono} fontSize={14} fill={C.ink} textAnchor="middle">{s.text}</text>
          </g>
        );
      })}
      <g transform="translate(0 408)">
        <line x1={0} x2={14} y1={-8} y2={-8} stroke={C.faint} strokeWidth={2} strokeDasharray="4 3" />
        <text x={20} y={-4} fontFamily={F.mono} fontSize={12} fill={C.sub}>signed call</text>
        <line x1={130} x2={144} y1={-8} y2={-8} stroke={C.ink} strokeWidth={3.5} />
        <text x={150} y={-4} fontFamily={F.mono} fontSize={12} fill={C.sub}>USDC moves</text>
      </g>
    </Svg>
  );
}

/* 5 - Guardrails: what the contract refuses, and the error it reverts with. */
function Guards() {
  const rows: [string, string][] = [
    ["A price above the ceiling", "AboveCeiling"],
    ["Escrow before the business approves", "WrongState"],
    ["A payout before the post is delivered", "WrongState"],
    ["Paying the same deal twice", "WrongState"],
  ];
  return (
    <Svg h={270}>
      <text x={0} y={22} fontFamily={F.mono} fontSize={13} fill={C.faint}>REFUSED</text>
      <text x={640} y={22} fontFamily={F.mono} fontSize={13} fill={C.faint}>CONTRACT REVERTS WITH</text>
      {rows.map(([k, v], i) => {
        const y = 44 + i * 56;
        return (
          <g key={k}>
            <line x1={0} x2={1000} y1={y} y2={y} stroke={C.line} />
            <text x={0} y={y + 36} fontFamily={F.body} fontSize={20} fill={C.ink}>{k}</text>
            <text x={640} y={y + 36} fontFamily={F.mono} fontSize={17} fill={C.red}>{v}</text>
          </g>
        );
      })}
    </Svg>
  );
}

/* 6 - How Scout Bar earns: only on a delivered post. */
function Model() {
  return (
    <Svg h={260}>
      <Box x={0} y={30} w={290} h={100} title="Post delivered" sub="creator paid the price" dark />
      <path d="M290 80 H350" stroke={C.ink} strokeWidth={1.5} markerEnd="url(#arr)" />
      <Box x={355} y={30} w={290} h={100} title="Scout Bar earns 15%" sub="taken at settlement" />
      <Box x={710} y={30} w={290} h={100} title="No post by the deadline" sub="price and fee refunded" dashed />
      <text x={0} y={200} fontFamily={F.mono} fontSize={15} fill={C.sub}>No subscription, and no fee on a post that never runs.</text>
    </Svg>
  );
}

export const DIAGRAMS = { Problem, Flow, Ceiling, Agents, Escrow, Guards, Model };
