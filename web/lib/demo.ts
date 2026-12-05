import { toMinor } from "@scout/shared";

/**
 * Seed data for the console.
 *
 * One module, so the campaign list, the campaign, the creator page and the
 * funds page cannot disagree with each other about what happened. Everything
 * here is a worked example with fixed figures and every page that renders it
 * says so at the top: a demo that looks live and is not is the fastest way to
 * lose a reader who checks.
 *
 * When the server's `Store` is implemented, this module is what gets replaced -
 * the shapes below are deliberately the ones `server/src/routes.ts` already
 * returns, so the swap is a fetch and not a rewrite.
 */

export type CampaignState = "drafting" | "discovering" | "negotiating" | "awaiting_approval" | "running" | "closed";

export type DealState =
  | "none"
  | "quoted"
  | "approved"
  | "escrowed"
  | "delivered"
  | "settled"
  | "rejected"
  | "expired";

/**
 * How a campaign commits money.
 *
 * Note what is *not* here: an option to pay above the ceiling. The ceiling is
 * computed from the brief's own economics and enforced in `PromoDeal.approve`,
 * which reverts on any price above it no matter who is calling - so there is no
 * setting on this page that could waive it, and pretending otherwise with a
 * greyed-out switch would misrepresent what the contract does.
 */
export type FundingMode = "review_each" | "auto_under_cap";

export interface ChatMessage {
  id: string;
  role: "you" | "scout";
  at: string;
  text: string;
  attachments?: { name: string; size: string; kind: string }[];
}

export interface CreatorRow {
  /** First seven bytes of keccak(surface, handle). The form used everywhere public. */
  hash: string;
  /**
   * Plaintext, shown to the business only.
   *
   * The business is buying a post from a named person and cannot approve a deal
   * without knowing who. What never carries a handle is the *published* record -
   * the consensus topics, the ENS names, the contract. That line is the whole
   * privacy design, and it runs between this screen and those, not around the
   * handle itself.
   */
  handle: string;
  surface: "x" | "farcaster" | "youtube" | "twitch";
  followers: number;
  reachRate: number;
  fit: number;
  relevantAudience: number;
  convRate: { low: number; mid: number; high: number };
  confidence: "high" | "medium" | "low";
  rationale: string;
  rateCardMinor: bigint | null;
  ceilingMinor: bigint;
  priceMinor: bigint | null;
  conversions: number;
  turns: number;
  outcome: "agreed" | "over_ceiling" | "refused" | "no_reply" | "open";
  dealState: DealState;
  priceBand: string | null;
  deliveries: number;
  medianResponseHours: number | null;
  overlapsWith?: string;
  sponsoredPostsLast90d: number;
  lastPosts: { at: string; text: string; replies: number }[];
}

export interface Campaign {
  id: string;
  name: string;
  product: string;
  conversionDef: string;
  valuePerConversionMinor: bigint;
  targetMarginBps: number;
  budgetMinor: bigint;
  deadline: string;
  state: CampaignState;
  fundingMode: FundingMode;
  /** Per-deal cap for `auto_under_cap`. Never raises the ceiling, only lowers it. */
  autoCapMinor: bigint;
  createdAt: string;
  messages: ChatMessage[];
  creators: CreatorRow[];
  /** How many were approached but are not on the slate, and why. */
  notShown: { over_ceiling: number; refused: number; no_reply: number; declined: number };
}

const posts = (...lines: [string, string, number][]) =>
  lines.map(([at, text, replies]) => ({ at, text, replies }));

export const CAMPAIGNS: Campaign[] = [
  {
    id: "tinybase-dec",
    name: "Tinybase, December",
    product: "A hosted Postgres branch per pull request.",
    conversionDef: "a free-trial signup",
    valuePerConversionMinor: toMinor("0.20"),
    targetMarginBps: 6_000,
    budgetMinor: toMinor("40.00"),
    deadline: "2026-12-20",
    state: "awaiting_approval",
    fundingMode: "review_each",
    autoCapMinor: toMinor("1.50"),
    createdAt: "2026-12-05T09:12:00.000Z",
    notShown: { over_ceiling: 11, refused: 9, no_reply: 15, declined: 61 },
    messages: [
      {
        id: "m1",
        role: "you",
        at: "05 Dec 09:12",
        text: "We sell a hosted Postgres branch per pull request. Backend engineers on small teams who already run Postgres. A conversion is a free-trial signup and one is worth about $0.20 to us. Budget $40.00, keep 60% margin, deadline the 20th.",
        attachments: [
          { name: "tinybase-brand-guide.pdf", size: "2.1 MB", kind: "pdf" },
          { name: "positioning-q4.md", size: "11 KB", kind: "md" },
        ],
      },
      {
        id: "m2",
        role: "scout",
        at: "05 Dec 09:13",
        text: "Read both. The brand guide gives me the tone to hold creators to and the positioning note tells me who you are not for, which is the more useful half. Two things before I start.\n\nYou said a signup is worth $0.20. Is that the signup or the conversion to paid? If it is the signup, my ceilings will be roughly eight times lower than if you meant the paid account, and I would rather ask than guess.\n\nSecond: anyone you do not want approached?",
      },
      {
        id: "m3",
        role: "you",
        at: "05 Dec 09:21",
        text: "The signup. We convert about 9% of trials to paid at $89/mo, so $0.20 is the blended figure we already use internally. Do not approach @BigCompetitor or anyone who has posted for them in the last 90 days.",
      },
      {
        id: "m4",
        role: "scout",
        at: "05 Dec 09:22",
        text: "Understood, and the exclusion is in code rather than in my prompt - I cannot be argued out of it by a good candidate.\n\nStarting discovery. ~4,000 accounts on the cheap pass, then the sixty best through a real assessment. I will come back with a slate of prices and a cost per signup for each, and the ceiling for every creator is computed before I send them a single message.",
      },
      {
        id: "m5",
        role: "scout",
        at: "05 Dec 11:06",
        text: "101 assessed, 40 worth pursuing. 61 declined - mostly wrong audience, three for engagement that does not look like it comes from people.\n\nThe one worth mentioning: a 214,000-follower devtools account came back DECLINE_WRONG_AUDIENCE. Reach is 0.4% and the replies are recruiters. A 4,100-follower account on the same list has 12% reach and an audience that argues about connection pooling. The second one is worth more to you and costs a tenth as much.",
      },
      {
        id: "m6",
        role: "scout",
        at: "05 Dec 15:52",
        text: "40 negotiations closed. Five settled under their ceilings, eleven held above and I walked away from all of them, nine said no and will never be approached again, fifteen never replied.\n\nSlate is ready: $6.85 total, 95 projected signups, $0.07 each. Nothing is committed - approve the rows you want.",
      },
    ],
    creators: [
      {
        hash: "a41f09c2",
        handle: "@pg_rachel",
        surface: "x",
        followers: 6_000,
        reachRate: 0.05,
        fit: 70,
        relevantAudience: 210,
        convRate: { low: 0.08, mid: 0.11, high: 0.15 },
        confidence: "medium",
        rationale:
          "Replies are about Postgres hosting costs rather than features. Audience is small-team backend engineers, which is the brief almost exactly.",
        rateCardMinor: toMinor("3.75"),
        ceilingMinor: toMinor("1.84"),
        priceMinor: toMinor("1.70"),
        conversions: 23,
        turns: 4,
        outcome: "agreed",
        dealState: "quoted",
        priceBand: "50-80",
        deliveries: 3,
        medianResponseHours: 6,
        sponsoredPostsLast90d: 1,
        lastPosts: posts(
          ["02 Dec", "Spent the morning working out why our staging branch costs more than production. It is the idle connections. It is always the idle connections.", 31],
          ["28 Nov", "If your migration takes longer than your CI run, the migration is the CI run.", 18],
          ["21 Nov", "Honest question: does anyone actually enjoy managing a Postgres box, or do we all just tolerate it", 64],
        ),
      },
      {
        hash: "19dd4e8b",
        handle: "@ci_marco",
        surface: "x",
        followers: 9_400,
        reachRate: 0.038,
        fit: 58,
        relevantAudience: 207,
        convRate: { low: 0.06, mid: 0.092, high: 0.14 },
        confidence: "medium",
        rationale:
          "Writes about CI pipelines weekly. Fit is good but not exact - half the audience is frontend, and the conversion estimate is carried by intent rather than reach.",
        rateCardMinor: null,
        ceilingMinor: toMinor("1.53"),
        priceMinor: toMinor("1.38"),
        conversions: 19,
        turns: 2,
        outcome: "agreed",
        dealState: "quoted",
        priceBand: "40-70",
        deliveries: 1,
        medianResponseHours: 14,
        sponsoredPostsLast90d: 0,
        lastPosts: posts(
          ["03 Dec", "Your pipeline is not slow. You are running the same four steps eleven times because nobody wanted to touch the YAML.", 47],
          ["25 Nov", "Preview environments are the single highest-leverage thing a small team can add and nobody does it because the database is annoying.", 92],
        ),
      },
      {
        hash: "f03c18da",
        handle: "@deploytuesday",
        surface: "x",
        followers: 11_200,
        reachRate: 0.031,
        fit: 61,
        relevantAudience: 212,
        convRate: { low: 0.04, mid: 0.104, high: 0.16 },
        confidence: "low",
        rationale:
          "Right niche, but only eleven posts in ninety days and the engagement is uneven. The range is wide because there is not much to read.",
        rateCardMinor: toMinor("2.25"),
        ceilingMinor: toMinor("1.79"),
        priceMinor: toMinor("1.78"),
        conversions: 22,
        turns: 6,
        outcome: "agreed",
        dealState: "quoted",
        priceBand: null,
        deliveries: 0,
        medianResponseHours: 31,
        sponsoredPostsLast90d: 2,
        lastPosts: posts(
          ["29 Nov", "Shipped on a Friday. Nothing broke. I do not trust it.", 12],
          ["06 Nov", "Three environments is two too many for a team of four.", 38],
        ),
      },
      {
        hash: "6c21ba70",
        handle: "@selfhost_ada",
        surface: "farcaster",
        followers: 4_100,
        reachRate: 0.12,
        fit: 82,
        relevantAudience: 403,
        convRate: { low: 0.03, mid: 0.045, high: 0.062 },
        confidence: "high",
        rationale:
          "Smallest audience on the slate and the highest intent on it. Posts about self-hosting costs and the replies are people who already pay for tooling.",
        rateCardMinor: toMinor("1.13"),
        ceilingMinor: toMinor("1.47"),
        priceMinor: toMinor("1.05"),
        conversions: 18,
        turns: 3,
        outcome: "agreed",
        dealState: "quoted",
        priceBand: "35-60",
        deliveries: 5,
        medianResponseHours: 3,
        overlapsWith: "19dd4e8b",
        sponsoredPostsLast90d: 1,
        lastPosts: posts(
          ["04 Dec", "Moved the whole stack off a managed provider and saved $340/mo. Took a weekend. Would do again. Ask me anything.", 118],
          ["30 Nov", "The honest cost of self-hosting is not the server, it is the Tuesday afternoon when the disk fills up.", 76],
        ),
      },
      {
        hash: "b7e4d019",
        handle: "@thebackendletter",
        surface: "x",
        followers: 2_800,
        reachRate: 0.19,
        fit: 64,
        relevantAudience: 340,
        convRate: { low: 0.021, mid: 0.038, high: 0.059 },
        confidence: "medium",
        rationale:
          "Newsletter rather than a feed, so reach is reliable and small. Opened at $0.60 and settled quickly; no published rate card to anchor against.",
        rateCardMinor: null,
        ceilingMinor: toMinor("1.10"),
        priceMinor: toMinor("0.95"),
        conversions: 13,
        turns: 3,
        outcome: "agreed",
        dealState: "quoted",
        priceBand: null,
        deliveries: 2,
        medianResponseHours: 9,
        sponsoredPostsLast90d: 0,
        lastPosts: posts(
          ["01 Dec", "This week: why your ORM's connection pool is lying to you, and three ways to find out.", 22],
        ),
      },
      {
        hash: "7b3e51a0",
        handle: "@sre_notes",
        surface: "x",
        followers: 18_600,
        reachRate: 0.042,
        fit: 55,
        relevantAudience: 429,
        convRate: { low: 0.02, mid: 0.04, high: 0.07 },
        confidence: "medium",
        rationale:
          "Decent fit and real reach, but held firm at $2.38 against a $1.72 ceiling across six turns. Walked away - the deal does not clear the brief's margin at their number.",
        rateCardMinor: toMinor("2.38"),
        ceilingMinor: toMinor("1.72"),
        priceMinor: null,
        conversions: 17,
        turns: 6,
        outcome: "over_ceiling",
        dealState: "none",
        priceBand: "70-110",
        deliveries: 0,
        medianResponseHours: 2,
        sponsoredPostsLast90d: 6,
        lastPosts: posts(
          ["05 Dec", "Postmortem culture is fine until the postmortem is the product.", 55],
          ["27 Nov", "Partnered with a monitoring company this week - genuinely use it, genuinely recommend it.", 41],
        ),
      },
      {
        hash: "c80a7f13",
        handle: "@kube_sam",
        surface: "x",
        followers: 7_300,
        reachRate: 0.061,
        fit: 49,
        relevantAudience: 218,
        convRate: { low: 0.01, mid: 0.03, high: 0.06 },
        confidence: "low",
        rationale:
          "Said no on the first message, politely and without a counter. Recorded permanently: this handle is not approached again, on this campaign or any later one.",
        rateCardMinor: null,
        ceilingMinor: toMinor("1.31"),
        priceMinor: null,
        conversions: 0,
        turns: 1,
        outcome: "refused",
        dealState: "none",
        priceBand: null,
        deliveries: 0,
        medianResponseHours: 1,
        sponsoredPostsLast90d: 0,
        lastPosts: posts(["02 Dec", "I don't do sponsored posts. Nothing personal.", 9]),
      },
    ],
  },
  {
    id: "lumen-nov",
    name: "Lumen Analytics, November",
    product: "Session replay that does not ship a 400kb script.",
    conversionDef: "a workspace created",
    valuePerConversionMinor: toMinor("0.55"),
    targetMarginBps: 5_000,
    budgetMinor: toMinor("22.50"),
    deadline: "2026-11-28",
    state: "closed",
    fundingMode: "auto_under_cap",
    autoCapMinor: toMinor("1.25"),
    createdAt: "2026-11-14T10:02:00.000Z",
    notShown: { over_ceiling: 6, refused: 4, no_reply: 9, declined: 38 },
    messages: [
      {
        id: "l1",
        role: "you",
        at: "14 Nov 10:02",
        text: "Session replay, no heavy script. Frontend engineers at companies small enough to care about bundle size. A workspace created is worth $0.55. $22.50, 50% margin, done by the 28th.",
      },
      {
        id: "l2",
        role: "scout",
        at: "14 Nov 10:03",
        text: "Running. One flag: $0.55 a workspace with a 50% margin gives me ceilings in the $2.25-3.50 range, which is above what most accounts this size ask for. Expect to pay rate card on several of these rather than negotiating down - that is the correct outcome, not a failure.",
      },
      {
        id: "l3",
        role: "scout",
        at: "26 Nov 18:40",
        text: "Closed. Seven deals, $10.30 total, 61 workspaces projected at $0.17 each. Six posts delivered and settled, one expired unposted and the escrow refunded itself on the 27th without anyone touching it.",
      },
    ],
    creators: [],
  },
];

export function campaign(id: string): Campaign | undefined {
  return CAMPAIGNS.find((c) => c.id === id);
}

export function creator(hash: string): { creator: CreatorRow; campaign: Campaign } | undefined {
  for (const c of CAMPAIGNS) {
    const found = c.creators.find((x) => x.hash === hash);
    if (found) return { creator: found, campaign: c };
  }
  return undefined;
}

/* ------------------------------------------------------------------ funds */

export interface Movement {
  at: string;
  what: string;
  campaignId: string | null;
  /** Positive is money arriving in the treasury, negative is money leaving it. */
  deltaMinor: bigint;
  kind: "deposit" | "escrow" | "settle" | "refund" | "commission" | "fee";
}

export const FUNDS = {
  /** Free to commit. */
  availableMinor: toMinor("46.07"),
  /** Approved and sitting in PromoDeal, not yet released. */
  escrowedMinor: toMinor("3.16"),
  /** Quoted and waiting for you. Not moved, not promised. */
  pendingApprovalMinor: toMinor("6.85"),
  /** Paid to creators, all time. */
  paidOutMinor: toMinor("10.30"),
  /** Scout's 15%, all time. */
  commissionPaidMinor: toMinor("1.55"),
};

export const MOVEMENTS: Movement[] = [
  { at: "08 Dec 11:47", what: "6c21ba70 settled - creator paid, commission taken", campaignId: "tinybase-dec", deltaMinor: -toMinor("1.21"), kind: "settle" },
  { at: "08 Dec 09:03", what: "19dd4e8b settled - creator paid, commission taken", campaignId: "tinybase-dec", deltaMinor: -toMinor("1.58"), kind: "settle" },
  { at: "07 Dec 14:19", what: "a41f09c2 settled - creator paid, commission taken", campaignId: "tinybase-dec", deltaMinor: -toMinor("1.96"), kind: "settle" },
  { at: "06 Dec 08:30", what: "Escrowed 3 approved deals", campaignId: "tinybase-dec", deltaMinor: -toMinor("4.74"), kind: "escrow" },
  { at: "05 Dec 09:10", what: "Deposit from treasury", campaignId: null, deltaMinor: toMinor("50.00"), kind: "deposit" },
  { at: "27 Nov 02:14", what: "Deal expired unposted - price and fee refunded in full", campaignId: "lumen-nov", deltaMinor: toMinor("1.78"), kind: "refund" },
  { at: "26 Nov 18:40", what: "Lumen Analytics - 6 deals settled", campaignId: "lumen-nov", deltaMinor: -toMinor("11.85"), kind: "settle" },
];

/** Scout's published cut. Capped as a constant in the contract. */
export const FEE_BPS = 1500;
