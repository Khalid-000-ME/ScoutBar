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
  { at: 106, name: "What Scout earns" },
];

export const LINES: Line[] = [
  // ------------------------------------------------------------- the waste
  { at: 1.0, hold: 5.0, text: "A brand pays $4,000 for one post.", sub: "Priced off a follower count, because that is the only number on the invoice.", place: "bottom" },
  { at: 6.5, hold: 5.0, text: "214,000 followers. 856 people saw it.", sub: "Reach, measured from their own last thirty posts: 0.4%.", place: "bottom" },
  { at: 12.0, hold: 4.5, text: "Three signups. $1,333 each.", place: "centre", worked: true },
  { at: 16.8, hold: 4.2, text: "And the money was gone when it was sent.", sub: "No escrow, no verification, nothing to claw back if the post never landed.", place: "bottom" },

  // ------------------------------------------------------------- the brief
  { at: 21.2, hold: 5.2, text: "Scout starts from the only number that matters.", sub: "What one customer is worth to you. Here, a free-trial signup is worth $8.", place: "bottom" },
  { at: 26.8, hold: 3.6, text: "Keep 60%. Everything after this is arithmetic.", place: "bottom" },

  // --------------------------------------------- where the customers are
  { at: 30.4, hold: 4.8, text: "4,112 accounts could post about this.", place: "bottom" },
  { at: 35.6, hold: 5.4, text: "Almost none of them have a rate card.", sub: "Nobody has ever paid them. Every influencer platform there is cannot see them.", place: "bottom" },
  { at: 41.2, hold: 3.4, text: "That is exactly where the customers are.", place: "centre" },

  // ------------------------------------------------------ how it finds them
  { at: 45.2, hold: 5.4, text: "A cheap model reads all 4,112 for $15.80.", sub: "Wrong audience, engagement that is not people, anyone who shills everything: gone.", place: "bottom", worked: true },
  { at: 51.2, hold: 5.4, text: "101 are worth the expensive one.", sub: "Observed reach, audience fit, a conversion range with a confidence attached to it.", place: "bottom", worked: true },

  // ----------------------------------------------------------- the ceiling
  { at: 59.0, hold: 5.4, text: "Then the number nobody else computes.", sub: "Projected signups × $8 × your margin = what this post is worth paying.", place: "bottom" },
  { at: 65.0, hold: 5.4, text: "4,100 followers: $57.60.  214,000 followers: $14.", place: "bottom", worked: true },
  { at: 71.0, hold: 4.4, text: "A ceiling in USDC, fixed before a word is sent.", place: "bottom" },

  // --------------------------------------------------------- negotiation
  { at: 77.0, hold: 5.0, text: "It opens under the ceiling and concedes in steps.", sub: "Six turns, then it stops. It never implies a budget or an urgency it does not have.", place: "bottom" },
  { at: 83.0, hold: 5.6, text: "Eleven held out above their ceiling.", sub: "It walked away from all eleven. It could not have paid them: the contract reverts above the ceiling.", place: "bottom", worked: true },

  // ------------------------------------------------------ escrow and release
  { at: 91.0, hold: 5.0, text: "You approve every deal, from your own account.", sub: "Scout holds no key to your money. It can quote. It cannot spend.", place: "bottom" },
  { at: 96.4, hold: 4.6, text: "The USDC goes into escrow. Not to the creator.", place: "bottom" },
  { at: 101.2, hold: 4.6, text: "Post verified, escrow releases.", sub: "Creator paid and 15% taken in one transaction. No post, and it refunds itself.", place: "bottom" },

  // ------------------------------------- what Scout earns, and what it becomes
  { at: 106.2, hold: 4.4, text: "Scout earns 15% of what settles. Nothing else.", sub: "No retainer, no fee per creator, no markup on the price. It fronts nothing and holds nothing.", place: "bottom", worked: true },
  { at: 110.8, hold: 4.4, text: "Every settled deal writes a price band to that creator's ENS name.", sub: "A public rate card for people who never had one. The roster compounds; the roster is the moat.", place: "bottom" },
  { at: 115.4, hold: 4.6, text: "$2.88 a projected signup.", sub: "Against $1,333 the old way. Every payment is on chain.", place: "centre", worked: true },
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
    title: "The money already spent",
    stats: [
      ["$4,000", "one sponsored post"],
      ["214,000", "followers"],
      ["856", "actually saw it (0.4%)"],
      ["3", "signups"],
      ["$1,333", "per signup", "bad"],
    ],
    note: "Media kits sell followers. Nobody prices what the post brings back.",
  },
  {
    title: "The brief: what a customer is worth",
    table: {
      head: ["Input", "Value"],
      rows: [
        { cells: ["A free-trial signup is worth", "$8.00"] },
        { cells: ["Share you keep", "60%"] },
        { cells: ["Most Scout may pay per signup", "$3.20"], tone: "good" },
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
    title: "Discovery, narrowed by fit",
    flow: [
      ["4,112", "accounts scanned"],
      ["101", "worth assessing"],
      ["40", "negotiations"],
      ["5", "settled deals"],
    ],
    note: "Cheap filters first, a model assessment only on the 101 that pass.",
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
    title: "The result, and what Scout earns",
    stats: [
      ["5", "deals"],
      ["$274", "spent of $1,600"],
      ["95", "projected signups"],
      ["$2.88", "per projected signup", "good"],
      ["15%", "Scout's fee, on settlement only"],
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
  let cursor = 0;
  for (const s of TIMELINE) {
    if (T < cursor + SLIDE_SECONDS) return { kind: "slide", index: s.act, local: T - cursor, act: s.act };
    cursor += SLIDE_SECONDS;
    const to = Math.min(s.to, LAST_CLIP_CUT);
    const len = to - s.from;
    if (T < cursor + len) return { kind: "clip", t: s.from + (T - cursor), act: s.act };
    cursor += len;
  }
  return { kind: "end", local: T - cursor, act: ACTS.length - 1 };
}

export function actStart(i: number): number {
  let cursor = 0;
  for (let k = 0; k < i; k++) cursor += SLIDE_SECONDS + (Math.min(TIMELINE[k]!.to, LAST_CLIP_CUT) - TIMELINE[k]!.from);
  return cursor;
}
