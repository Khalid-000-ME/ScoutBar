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
 * Title slides between the clips.
 *
 * Each act opens on a flat slide with its one claim, then cuts to the 3D
 * clip that shows it. The slide says it; the clip proves it.
 */
export const SLIDE_SECONDS = 4;

export const SLIDES: { title: string; sub: string }[] = [
  { title: "$4,000 for three signups.", sub: "Brands buy reach. Reach is not customers." },
  { title: "Start from what a customer is worth.", sub: "One sentence. Everything after it is arithmetic." },
  { title: "The customers are with small creators.", sub: "Thousands of followers, not millions - and the right ones." },
  { title: "4,112 scanned. 101 worth assessing.", sub: "Fit first. Follower count last." },
  { title: "A price limit, fixed before contact.", sub: "Projected signups × what one is worth to you." },
  { title: "Forty negotiations at once.", sub: "Never above the limit. The contract refuses anything higher." },
  { title: "USDC in escrow, not in their wallet.", sub: "Released on a verified post. Refunded if there isn't one." },
  { title: "15% on settlement. Nothing otherwise.", sub: "Every deal writes a price band to a public roster." },
];

export type Segment =
  | { kind: "slide"; index: number; local: number; act: number }
  | { kind: "clip"; t: number; act: number };

/** The film as it plays: slide, clip, slide, clip ... */
export const TIMELINE = ACTS.map((a, i) => {
  const end = ACTS[i + 1]?.at ?? DURATION;
  return { act: i, from: a.at, to: end };
});

export const TOTAL = DURATION + ACTS.length * SLIDE_SECONDS;

export function segmentAt(T: number): Segment {
  let cursor = 0;
  for (const s of TIMELINE) {
    if (T < cursor + SLIDE_SECONDS) return { kind: "slide", index: s.act, local: T - cursor, act: s.act };
    cursor += SLIDE_SECONDS;
    const len = s.to - s.from;
    if (T < cursor + len) return { kind: "clip", t: s.from + (T - cursor), act: s.act };
    cursor += len;
  }
  return { kind: "clip", t: DURATION, act: ACTS.length - 1 };
}

/** The master time at which an act's slide begins. */
export function actStart(i: number): number {
  let cursor = 0;
  for (let k = 0; k < i; k++) cursor += SLIDE_SECONDS + (TIMELINE[k]!.to - TIMELINE[k]!.from);
  return cursor;
}
