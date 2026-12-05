/**
 * The pitch, as a script.
 *
 * The film is one continuous shot down a pipeline: four thousand candidates
 * go in one end and five deals come out the other, and the camera travels
 * with them. Every caption here names what is physically happening on screen
 * at that moment - if a line cannot be pointed at, it does not belong in a
 * film and belongs on the website instead.
 *
 * The figures are the worked example from the demo campaign, the same chain
 * the app shows: 4,112 candidates, 101 assessed, 40 negotiated, 5 settled.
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

/** The gates, in order. Also the chapter list in the transport. */
export const ACTS: { at: number; name: string }[] = [
  { at: 0, name: "The brief" },
  { at: 14, name: "Discovery" },
  { at: 30, name: "The cheap pass" },
  { at: 44, name: "The assessment" },
  { at: 62, name: "The ceiling" },
  { at: 78, name: "Negotiation" },
  { at: 94, name: "Escrow" },
  { at: 106, name: "The result" },
];

export const LINES: Line[] = [
  // ------------------------------------------------------------- the brief
  { at: 1.5, hold: 5.0, text: "You sell something.", sub: "A free-trial signup is worth $8 to you. You want to keep 60% of that.", place: "bottom" },
  { at: 7.0, hold: 5.5, text: "That is the whole brief.", sub: "Two numbers. Everything downstream is computed from them.", place: "bottom" },

  // --------------------------------------------------------------- discovery
  { at: 14.5, hold: 5.5, text: "4,112 accounts could post about it.", place: "bottom" },
  { at: 20.5, hold: 6.0, text: "Every one of them prices by follower count.", sub: "Nobody in this stream can tell you what a customer costs. Including the expensive ones.", place: "bottom" },

  // --------------------------------------------------------- the cheap pass
  { at: 30.5, hold: 5.5, text: "A wide, cheap pass reads all of them.", sub: "Haiku, one prompt, the rubric cached. $15.80 for the lot.", place: "bottom" },
  { at: 36.5, hold: 6.0, text: "101 survive it.", sub: "The rest are the wrong audience, or the engagement does not look like it came from people.", place: "bottom", worked: true },

  // -------------------------------------------------------- the assessment
  { at: 44.5, hold: 5.5, text: "Now the expensive model looks properly.", sub: "Observed reach, audience fit, a conversion range with a confidence on it.", place: "bottom" },
  { at: 50.5, hold: 5.5, text: "Height is what the post is worth paying.", sub: "Not followers. Projected customers × $8, less your margin.", place: "bottom" },
  { at: 56.5, hold: 5.0, text: "The biggest account has the lowest bar.", sub: "214,000 followers. 856 reach. Three signups. Worth $14.", place: "bottom", worked: true },

  // ------------------------------------------------------------- the ceiling
  { at: 62.5, hold: 5.5, text: "That bar is the ceiling.", sub: "Fixed before the first message is sent, one per creator.", place: "centre" },
  { at: 68.5, hold: 6.0, text: "It is in the escrow contract, not in the agent.", sub: "A transaction above it reverts. The agent cannot authorise one, and neither can you.", place: "bottom" },

  // ----------------------------------------------------------- negotiation
  { at: 78.5, hold: 5.0, text: "Forty negotiations, six turns each.", place: "bottom", worked: true },
  { at: 84.0, hold: 5.5, text: "Eleven held out above their ceiling.", sub: "The agent walked away from all eleven. Nine refused outright. Fifteen never replied.", place: "bottom", worked: true },

  // ---------------------------------------------------------------- escrow
  { at: 94.5, hold: 5.5, text: "Five deals. You approve each one.", sub: "The money goes into escrow, not to the creator.", place: "bottom", worked: true },
  { at: 100.5, hold: 4.5, text: "No post, no payment.", sub: "The escrow expires on its own and refunds itself. Nobody has to notice.", place: "bottom" },

  // ------------------------------------------------------------- the result
  { at: 106.5, hold: 5.5, text: "$274. 95 signups. $2.88 each.", place: "centre", worked: true },
  { at: 113.0, hold: 6.5, text: "It tells you what a customer will cost.", place: "centre" },
];

export function linesAt(t: number): Line[] {
  return LINES.filter((l) => t >= l.at && t < l.at + l.hold);
}

export function workedAt(t: number): boolean {
  return linesAt(t).some((l) => l.worked);
}
