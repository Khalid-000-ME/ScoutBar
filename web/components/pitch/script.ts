/**
 * The pitch, as a script.
 *
 * The film has to do four things in two minutes, in this order, or it does
 * none of them: make the waste felt, show where the customers actually are,
 * show the one number nobody else computes, and show that the money is under
 * the buyer's control the entire time.
 *
 * The fourth is not a footnote. An agent that spends your money on your
 * behalf is a thing people are right to be afraid of, and every answer to
 * that fear here is a mechanism rather than a promise: a ceiling the
 * contract enforces, an approval only the business can give, USDC in escrow
 * instead of a transfer, a release that needs a verified post, and a refund
 * that needs nobody to notice. Those are the beats a judge should remember.
 *
 * Figures are the worked example from the demo campaign - 4,112 candidates,
 * 101 assessed, 40 negotiated, 5 settled, $274, 95 signups - and the film
 * says so on screen whenever one is up.
 */

export interface Line {
  at: number;
  hold: number;
  text: string;
  sub?: string;
  place?: "centre" | "bottom";
  worked?: boolean;
}

export const DURATION = 120;

export const ACTS: { at: number; name: string }[] = [
  { at: 0, name: "The waste" },
  { at: 20, name: "The brief" },
  { at: 28, name: "Where the customers are" },
  { at: 44, name: "How it finds them" },
  { at: 58, name: "The ceiling" },
  { at: 76, name: "Negotiation" },
  { at: 90, name: "Escrow" },
  { at: 106, name: "What Scout Bar earns" },
];

export const LINES: Line[] = [
  // ------------------------------------------------------------- the waste
  { at: 1.0, hold: 5.0, text: "A brand spends $4,000 on one sponsored post.", sub: "The price came from a follower count. That is all the media kit offered.", place: "bottom" },
  { at: 6.5, hold: 5.0, text: "214,000 followers. Only 856 people saw it.", sub: "That is 0.4% reach.", place: "bottom" },
  { at: 12.0, hold: 4.5, text: "Three signups. $1,333 each.", place: "centre", worked: true },
  { at: 16.8, hold: 4.2, text: "The money was gone the moment it was sent.", sub: "No escrow. No proof of delivery. No refund.", place: "bottom" },

  // ------------------------------------------------------------- the brief
  { at: 21.2, hold: 5.2, text: "Scout Bar starts with one question.", sub: "What is a customer worth to you? Here: $8 per free-trial signup.", place: "bottom" },
  { at: 26.8, hold: 3.6, text: "You keep 60%. The rest is the most it will ever pay.", place: "bottom" },

  // --------------------------------------------- where the customers are
  { at: 30.4, hold: 4.8, text: "Thousands of small creators could post about this.", place: "bottom" },
  { at: 35.6, hold: 5.4, text: "Most have never been paid for a post.", sub: "No rate card, no agency. Ad platforms do not even see them.", place: "bottom" },
  { at: 41.2, hold: 3.4, text: "That is where the buyers are.", place: "centre" },

  // ------------------------------------------------------ how it finds them
  { at: 45.2, hold: 5.4, text: "Every account is screened.", sub: "Wrong audience, fake engagement, accounts that promote anything: filtered out.", place: "bottom", worked: true },
  { at: 51.2, hold: 5.4, text: "The rest are assessed in depth.", sub: "Real reach, audience fit, and a likely conversion rate.", place: "bottom", worked: true },

  // ----------------------------------------------------------- the ceiling
  { at: 59.0, hold: 5.4, text: "Each creator gets a price ceiling.", sub: "Projected signups × what one is worth to you.", place: "bottom" },
  { at: 65.0, hold: 5.4, text: "The small account is worth four times the big one.", place: "bottom", worked: true },
  { at: 71.0, hold: 4.4, text: "The ceiling is set before the first message.", place: "bottom" },

  // --------------------------------------------------------- negotiation
  { at: 77.0, hold: 5.0, text: "The agent negotiates with forty creators at once.", sub: "It opens low, concedes in small steps, and stops after six turns.", place: "bottom" },
  { at: 83.0, hold: 5.6, text: "Eleven wanted more than their ceiling.", sub: "The agent walked away. The contract would have refused the deal anyway.", place: "bottom", worked: true },

  // ------------------------------------------------------ escrow and release
  { at: 91.0, hold: 5.0, text: "You approve each deal yourself.", sub: "The agent can propose a price. It can never move your money.", place: "bottom" },
  { at: 96.4, hold: 4.6, text: "Your USDC goes into escrow, not to the creator.", place: "bottom" },
  { at: 101.2, hold: 4.6, text: "Once the post is verified, the escrow pays out.", sub: "Creator paid, 15% fee taken, one transaction. No post means a full refund.", place: "bottom" },
];

export function linesAt(t: number): Line[] {
  return LINES.filter((l) => t >= l.at && t < l.at + l.hold);
}

export function workedAt(t: number): boolean {
  return linesAt(t).some((l) => l.worked);
}

/**
 * Data slides between the clips.
 *
 * Each act opens on a slide that carries the detail a judge would ask for -
 * the figures, the formula, the funnel - then cuts to the clip that shows it
 * moving. The slide explains; the clip demonstrates.
 */
export const SLIDE_SECONDS = 7;
export const END_SECONDS = 6;

type Tone = "good" | "bad" | undefined;

export interface Slide {
  title: string;
  /** Big figures in a row. */
  stats?: [value: string, label: string, tone?: Tone][];
  /** A chain read left to right. */
  flow?: [value: string, label: string][];
  /** A small comparison table. */
  table?: { head: string[]; rows: { cells: string[]; tone?: Tone }[] };
  /** One line of working, set in mono. */
  formula?: string;
  note?: string;
}

export const SLIDES: Slide[] = [
  {
    title: "Where the money goes today",
    stats: [
      ["$4,000", "one sponsored post"],
      ["214,000", "followers"],
      ["856", "actually saw it (0.4%)"],
      ["3", "signups"],
      ["$1,333", "per signup", "bad"],
    ],
    note: "Brands pay for followers. Nobody prices what a post actually brings back.",
  },
  {
    title: "The brief: what a customer is worth",
    table: {
      head: ["Input", "Value"],
      rows: [
        { cells: ["A free-trial signup is worth", "$8.00"] },
        { cells: ["Share you keep", "60%"] },
        { cells: ["Most Scout Bar will pay per signup", "$3.20"], tone: "good" },
        { cells: ["Campaign budget", "$1,600"] },
      ],
    },
    formula: "ceiling = projected signups × $8 × (1 − 60%)",
  },
  {
    title: "Small accounts beat big ones",
    table: {
      head: ["Creator", "Reach", "Fit", "Projected signups", "Worth paying"],
      rows: [
        { cells: ["214,000 followers", "0.4%", "low", "3", "$14"], tone: "bad" },
        { cells: ["4,100 followers", "12%", "high", "18", "$57.60"], tone: "good" },
      ],
    },
    note: "Reach falls faster than audience grows. The niche account is worth four times more.",
  },
  {
    title: "From thousands of accounts to five deals",
    flow: [
      ["4,112", "accounts scanned"],
      ["101", "worth assessing"],
      ["40", "negotiations"],
      ["5", "settled deals"],
    ],
    note: "A quick screen on everyone, a deep assessment only on the 101 that pass.",
  },
  {
    title: "How one ceiling is computed",
    flow: [
      ["4,100", "followers"],
      ["492", "reached · 12%"],
      ["18", "projected signups"],
      ["$57.60", "ceiling · 18 × $3.20"],
    ],
    note: "Fixed before the first message. The agent cannot be talked above it.",
  },
  {
    title: "Forty negotiations at once",
    stats: [
      ["5", "agreed under the ceiling", "good"],
      ["11", "held above it — walked away", "bad"],
      ["9", "refused"],
      ["15", "never replied"],
    ],
    formula: "max 6 turns each · a no is permanent · above ceiling → contract reverts",
  },
  {
    title: "USDC escrow, released on proof",
    table: {
      head: ["Step", "Who", "On Hedera testnet"],
      rows: [
        { cells: ["Quote $10.00 under a $14.00 ceiling", "agent", "signed"] },
        { cells: ["Approve", "business only", "signed"] },
        { cells: ["Escrow $11.50 USDC (price + 15%)", "contract", "held"] },
        { cells: ["Post verified → creator +$10.00, fee +$1.50", "anyone can settle", "settled"], tone: "good" },
      ],
    },
    note: "No post by the deadline: price and fee refund automatically.",
  },
  {
    title: "The result, and what Scout Bar earns",
    stats: [
      ["5", "deals"],
      ["$274", "spent of $1,600"],
      ["95", "projected signups"],
      ["$2.88", "per projected signup", "good"],
      ["15%", "Scout Bar's fee, on settlement only"],
    ],
    note: "Every settlement writes a price band to the creator's public roster name — the moat compounds.",
  },
];

export type Segment =
  | { kind: "slide"; index: number; local: number; act: number }
  | { kind: "clip"; t: number; act: number }
  | { kind: "end"; local: number; act: number };

export const TIMELINE = ACTS.map((a, i) => ({ act: i, from: a.at, to: ACTS[i + 1]?.at ?? DURATION }));

/** The last clip stops before the lighthouse; the film ends on the mark. */
const LAST_CLIP_CUT = 106;

export const TOTAL =
  ACTS.length * SLIDE_SECONDS + (LAST_CLIP_CUT - (ACTS[0]?.at ?? 0)) + END_SECONDS;

export function segmentAt(T: number): Segment {
  // The film opens on the mark and the tagline.
  if (T < END_SECONDS) return { kind: "end", local: T, act: 0 };
  let cursor = END_SECONDS;
  for (const s of TIMELINE) {
    if (T < cursor + SLIDE_SECONDS) return { kind: "slide", index: s.act, local: T - cursor, act: s.act };
    cursor += SLIDE_SECONDS;
    const to = Math.min(s.to, LAST_CLIP_CUT);
    const len = to - s.from;
    if (T < cursor + len) return { kind: "clip", t: s.from + (T - cursor), act: s.act };
    cursor += len;
  }
  return { kind: "clip", t: LAST_CLIP_CUT, act: ACTS.length - 1 };
}

export function actStart(i: number): number {
  let cursor = END_SECONDS;
  for (let k = 0; k < i; k++) cursor += SLIDE_SECONDS + (Math.min(TIMELINE[k]!.to, LAST_CLIP_CUT) - TIMELINE[k]!.from);
  return cursor;
}

/**
 * The picture's clock inside a clip.
 *
 * The 3D is one continuous take, so the next act's objects begin arriving a
 * few seconds before its act starts. Inside a clip the picture is held on a
 * settled frame at both ends - captions keep running on the real clock - so
 * a slide never cuts in over something half-built.
 */
export const HOLD_HEAD = 1.5;
export const HOLD_TAIL = 6;

export function pictureTime(act: number, t: number): number {
  const s = TIMELINE[act];
  if (!s) return t;
  const to = Math.min(s.to, LAST_CLIP_CUT);
  const lo = s.from + HOLD_HEAD;
  const hi = Math.max(lo, to - HOLD_TAIL);
  return Math.min(hi, Math.max(lo, t));
}
