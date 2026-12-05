/**
 * One diagram per data slide.
 *
 * Plain SVG, black and white: a diagram earns its place only if the
 * point is clearer than the numbers alone. Ink for structure, greys for the
 * thing being measured. Colour is spent only where a number is the alarm.
 */

const C = {
  ink: "#111418",
  sub: "#5b636e",
  faint: "#9aa1ab",
  line: "#e2e5ea",
  fill: "#f2f3f5",
  blue: "#111418",
  blue2: "#8b929c",
  blue3: "#d8dbe0",
  green: "#111418",
  greenSoft: "#f2f3f5",
  red: "#c4321f",
  redSoft: "#f2f3f5",
};

const T = {
  label: { fontSize: 17, fill: C.sub, fontFamily: "var(--font-body)" },
  mono: { fontSize: 15, fill: C.sub, fontFamily: "var(--font-mono)" },
  value: { fontSize: 30, fill: C.ink, fontFamily: "var(--font-body)", letterSpacing: "-0.02em" },
  big: { fontSize: 44, fill: C.ink, fontFamily: "var(--font-body)", letterSpacing: "-0.03em" },
};

function Svg({ h, children }: { h: number; children: React.ReactNode }) {
  return (
    <svg className="dia" viewBox={`0 0 1000 ${h}`} role="img" preserveAspectRatio="xMidYMid meet">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" fill={C.sub} />
        </marker>
        <marker id="arrG" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" fill={C.green} />
        </marker>
        <marker id="arrB" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" fill={C.blue2} />
        </marker>
      </defs>
      {children}
    </svg>
  );
}

/* 1 - Where the money goes today: a leak, on a log scale. */
function Waste() {
  const rows: [string, number, string, string][] = [
    ["Followers", 214000, "214,000", C.blue3],
    ["Saw the post", 856, "856 · 0.4%", C.blue2],
    ["Signed up", 3, "3", C.ink],
  ];
  const w = (v: number) => 40 + (360 * Math.log10(v)) / Math.log10(214000);
  return (
    <Svg h={330}>
      {rows.map(([k, v, label, col], i) => {
        const y = 20 + i * 90;
        return (
          <g key={k}>
            <text x={0} y={y + 38} {...T.label}>{k}</text>
            <rect x={170} y={y + 8} width={w(v)} height={46} rx={6} fill={col} />
            <text x={170 + w(v) + 14} y={y + 41} {...T.value} fontSize={24}>{label}</text>
          </g>
        );
      })}
      <text x={170} y={318} {...T.mono} fontSize={13} fill={C.faint}>bar length on a log scale</text>
      <g transform="translate(760 40)">
        <rect width={240} height={230} rx={14} fill={C.redSoft} />
        <text x={24} y={46} {...T.label}>A $4,000 post</text>
        <text x={24} y={80} {...T.label}>÷ 3 signups</text>
        <line x1={24} x2={216} y1={104} y2={104} stroke={C.line} />
        <text x={24} y={160} {...T.big} fill={C.red}>$1,333</text>
        <text x={24} y={196} {...T.label}>per signup</text>
      </g>
    </Svg>
  );
}

/* 2 - What a customer is worth: one dollar figure, split. */
function Brief() {
  return (
    <Svg h={300}>
      <text x={0} y={30} {...T.label}>One free-trial signup is worth</text>
      <text x={0} y={78} {...T.big}>$8.00</text>
      <path d="M0 108 V98 H1000 V108" fill="none" stroke={C.faint} />
      <rect x={0} y={118} width={598} height={64} rx={6} fill={C.fill} />
      <rect x={602} y={118} width={398} height={64} rx={6} fill={C.blue} />
      <text x={22} y={158} {...T.label} fill={C.ink} fontSize={19}>You keep 60% · $4.80</text>
      <text x={624} y={158} {...T.label} fill="#fff" fontSize={19}>Most Scout Bar pays · $3.20</text>
      <g transform="translate(602 214)">
        <text x={0} y={22} {...T.mono} fill={C.ink}>ceiling per creator</text>
        <text x={0} y={52} {...T.mono} fill={C.ink}>= projected signups × $3.20</text>
      </g>
      <text x={0} y={236} {...T.mono}>budget $1,600</text>
    </Svg>
  );
}

/* 3 - Small accounts beat big ones: followers on the left, value on the right. */
function Compare() {
  const rows = [
    { who: "214,000 followers", meta: "0.4% reach · 3 signups", f: 214000, v: 14, vl: "$14", col: C.blue2 },
    { who: "4,100 followers", meta: "12% reach · 18 signups", f: 4100, v: 57.6, vl: "$57.60", col: C.ink },
  ];
  const mid = 500;
  return (
    <Svg h={300}>
      <text x={mid - 20} y={24} {...T.mono} textAnchor="end">FOLLOWERS</text>
      <text x={mid + 20} y={24} {...T.mono}>WORTH PAYING</text>
      <line x1={mid} x2={mid} y1={40} y2={290} stroke={C.line} strokeWidth={2} />
      {rows.map((r, i) => {
        const y = 60 + i * 120;
        const lw = (r.f / 214000) * 330;
        const rw = (r.v / 57.6) * 330;
        return (
          <g key={r.who}>
            <rect x={mid - 10 - lw} y={y} width={Math.max(lw, 4)} height={50} rx={5} fill={C.blue3} />
            <text x={mid - 20 - Math.max(lw, 4)} y={y + 22} {...T.label} fill={C.ink} textAnchor="end" fontSize={18}>{r.who}</text>
            <text x={mid - 20 - Math.max(lw, 4)} y={y + 46} {...T.mono} textAnchor="end" fontSize={13}>{r.meta}</text>
            <rect x={mid + 10} y={y} width={rw} height={50} rx={5} fill={r.col} />
            <text x={mid + 24 + rw} y={y + 35} {...T.value} fill={r.col}>{r.vl}</text>
          </g>
        );
      })}
    </Svg>
  );
}

/* 4 - From thousands of accounts to five deals: a funnel with rates. */
function Funnel() {
  const st = [
    { n: "4,112", k: "Screened", h: 260 },
    { n: "101", k: "Assessed in depth", h: 170 },
    { n: "40", k: "Negotiated", h: 120 },
    { n: "5", k: "Settled", h: 70 },
  ];
  const rates = ["2.5%", "40%", "12.5%"];
  const mid = 150;
  return (
    <Svg h={330}>
      {st.map((s, i) => {
        const x = i * 260;
        const next = st[i + 1]?.h ?? s.h * 0.75;
        const col = ["#d8dbe0", "#aab0b8", "#6b7280", C.ink][i];
        return (
          <g key={s.k}>
            <path
              d={`M${x} ${mid - s.h / 2} L${x + 200} ${mid - next / 2} L${x + 200} ${mid + next / 2} L${x} ${mid + s.h / 2} Z`}
              fill={col}
            />
            <text x={x + 14} y={mid + 10} {...T.value} fill={i < 2 ? C.ink : "#fff"}>{s.n}</text>
            <text x={x} y={310} {...T.label} fill={C.ink}>{s.k}</text>
            {i < 3 && (
              <text x={x + 230} y={mid + 6} {...T.mono} textAnchor="middle" fill={C.faint}>{rates[i]}</text>
            )}
          </g>
        );
      })}
    </Svg>
  );
}

/* 5 - How one ceiling is computed: four values joined by the operation between them. */
function Ceiling() {
  const nodes = [
    { v: "4,100", k: "followers" },
    { v: "492", k: "reached" },
    { v: "18", k: "projected signups" },
    { v: "$57.60", k: "ceiling" },
  ];
  const ops = ["× 12% reach", "× fit × conversion", "× $3.20"];
  return (
    <Svg h={180}>
      {nodes.map((n, i) => {
        const x = i * 270;
        const last = i === 3;
        return (
          <g key={n.k}>
            <rect x={x} y={40} width={190} height={130} rx={14} fill={last ? C.ink : C.fill} />
            <text x={x + 22} y={104} {...T.big} fontSize={40} fill={last ? "#fff" : C.ink}>{n.v}</text>
            <text x={x + 22} y={142} {...T.mono} fill={last ? "#c7ccd4" : C.sub}>{n.k}</text>
            {i < 3 && (
              <g>
                <line x1={x + 196} x2={x + 262} y1={105} y2={105} stroke={C.sub} strokeWidth={2} markerEnd="url(#arr)" />
                <text x={x + 229} y={26} {...T.mono} fontSize={14} fill={C.sub} textAnchor="middle">{ops[i]}</text>
                <line x1={x + 229} x2={x + 229} y1={34} y2={96} stroke={C.blue3} strokeDasharray="3 4" />
              </g>
            )}
          </g>
        );
      })}
    </Svg>
  );
}

/* 6 - Forty negotiations: one square per creator. */
function Outcomes() {
  const groups: [string, number, string, string][] = [
    ["Agreed under the ceiling", 5, C.ink, "paid only on a verified post"],
    ["Asked above the ceiling", 11, "#6b7280", "the agent walked away"],
    ["Refused", 9, "#aab0b8", "a no is permanent"],
    ["Never replied", 15, "#e6e8eb", "dropped after the deadline"],
  ];
  const cells: string[] = groups.flatMap(([, n, c]) => Array(n).fill(c));
  return (
    <Svg h={290}>
      {cells.map((c, i) => (
        <rect key={i} x={(i % 10) * 50} y={Math.floor(i / 10) * 50 + 40} width={42} height={42} rx={6} fill={c} />
      ))}
      <text x={0} y={22} {...T.mono}>40 CREATORS, ONE SQUARE EACH</text>
      {groups.map(([k, n, c, why], i) => (
        <g key={k} transform={`translate(560 ${50 + i * 60})`}>
          <rect width={16} height={16} y={-13} rx={3} fill={c} />
          <text x={28} y={0} {...T.label} fill={C.ink} fontSize={19}>{n} · {k}</text>
          <text x={28} y={24} {...T.mono} fontSize={13}>{why}</text>
        </g>
      ))}
    </Svg>
  );
}

/* 7 - USDC escrow: a sequence across the four parties. */
function Escrow() {
  const lanes = ["Business", "Scout Bar agent", "Escrow contract", "Creator"];
  const lx = (i: number) => 110 + i * 260;
  const steps: { from: number; to: number; text: string; money?: boolean }[] = [
    { from: 1, to: 2, text: "1 · quote $10 (ceiling $14)" },
    { from: 0, to: 2, text: "2 · approve" },
    { from: 0, to: 2, text: "3 · deposit $11.50 USDC", money: true },
    { from: 1, to: 2, text: "4 · post verified" },
    { from: 2, to: 3, text: "5 · release $10.00", money: true },
    { from: 2, to: 1, text: "5 · fee $1.50", money: true },
  ];
  return (
    <Svg h={420}>
      {lanes.map((l, i) => (
        <g key={l}>
          <rect x={lx(i) - 95} y={0} width={190} height={46} rx={10} fill={i === 2 ? C.ink : C.fill} />
          <text x={lx(i)} y={29} {...T.label} fill={i === 2 ? "#fff" : C.ink} textAnchor="middle" fontSize={17}>{l}</text>
          <line x1={lx(i)} x2={lx(i)} y1={46} y2={410} stroke={i === 2 ? C.ink : C.line} strokeWidth={i === 2 ? 2 : 1.5} strokeDasharray={i === 2 ? undefined : "4 5"} />
        </g>
      ))}
      {steps.map((s, i) => {
        const y = 92 + i * 56;
        const dir = s.to > s.from ? 1 : -1;
        const x1 = lx(s.from) + dir * 6;
        const x2 = lx(s.to) - dir * 8;
        const col = s.money ? C.ink : C.blue2;
        return (
          <g key={i}>
            <line x1={x1} x2={x2} y1={y} y2={y} stroke={col} strokeWidth={s.money ? 3.5 : 2} strokeDasharray={s.money ? undefined : "7 5"} markerEnd={s.money ? "url(#arrG)" : "url(#arrB)"} />
            <text x={(x1 + x2) / 2} y={y - 10} {...T.mono} fontSize={14} fill={C.ink} textAnchor="middle">{s.text}</text>
          </g>
        );
      })}
      <g transform="translate(0 408)">
        <line x1={0} x2={14} y1={-8} y2={-8} stroke={C.blue2} strokeWidth={2} strokeDasharray="4 3" />
        <text x={20} y={-4} {...T.mono} fontSize={12}>signed call</text>
        <line x1={130} x2={144} y1={-8} y2={-8} stroke={C.ink} strokeWidth={3.5} />
        <text x={150} y={-4} {...T.mono} fontSize={12}>USDC moves</text>
      </g>
    </Svg>
  );
}

/* 8 - The result: cost per signup, then where the budget went. */
function Result() {
  return (
    <Svg h={320}>
      <text x={0} y={22} {...T.mono}>COST PER SIGNUP</text>
      <text x={0} y={70} {...T.label} fill={C.ink}>Big-account post</text>
      <rect x={220} y={44} width={640} height={40} rx={5} fill={C.blue3} />
      <text x={876} y={74} {...T.value}>$1,333</text>
      <text x={0} y={130} {...T.label} fill={C.ink}>Scout Bar</text>
      <rect x={220} y={104} width={4} height={40} rx={2} fill={C.ink} />
      <text x={238} y={134} {...T.value}>$2.88</text>
      <text x={330} y={133} {...T.mono} fontSize={14}>per projected signup · 95 projected</text>

      <text x={0} y={206} {...T.mono}>WHERE THE $1,600 BUDGET WENT</text>
      <rect x={0} y={222} width={1000} height={44} rx={6} fill={C.fill} />
      <rect x={0} y={222} width={171} height={44} rx={6} fill={C.ink} />
      <rect x={171} y={222} width={26} height={44} fill={C.blue2} />
      <g transform="translate(0 300)">
        <rect y={-12} width={12} height={12} rx={2} fill={C.ink} />
        <text x={20} y={-1} {...T.mono} fontSize={14}>creators $274</text>
        <rect x={170} y={-12} width={12} height={12} rx={2} fill={C.blue2} />
        <text x={190} y={-1} {...T.mono} fontSize={14}>Scout Bar fee 15% · $41.10</text>
        <rect x={460} y={-12} width={12} height={12} rx={2} fill={C.fill} stroke={C.line} />
        <text x={480} y={-1} {...T.mono} fontSize={14}>unspent $1,284.90</text>
      </g>
    </Svg>
  );
}

export const DIAGRAMS: (() => React.ReactElement)[] = [Waste, Brief, Compare, Funnel, Ceiling, Outcomes, Escrow, Result];
