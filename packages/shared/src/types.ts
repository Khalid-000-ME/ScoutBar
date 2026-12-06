import type { ReasonCode, Verdict } from "./reason-codes.js";

/** `keccak256(surface + ":" + normalizedHandle)`. The only form that ever leaves this machine. */
export type HandleHash = `0x${string}`;

/** The public surfaces a candidate can be read from. Public pages and public APIs only. */
export const SURFACES = ["x", "farcaster", "youtube", "twitch", "bluesky"] as const;
export type Surface = (typeof SURFACES)[number];

/* ---------------------------------------------------------------- the brief */

/**
 * What a business asks for.
 *
 * The three fields that make this product different from every other one are
 * `conversionDef`, `valuePerConversionMinor` and `targetMarginBps`. Without them
 * there is no ceiling, and without a ceiling the agent is just haggling.
 */
export interface Brief {
  id: string;
  /** Who is paying. Display name, and the address the money comes from. */
  business: string;
  businessAddress: `0x${string}`;
  /** What they sell, in their own words. <=600 chars. */
  product: string;
  /** Who should see it, in their own words. */
  audience: string;
  /** What counts as a conversion. "a free-trial signup", "a paid order". */
  conversionDef: string;
  /** What one of those is worth to the business, minor units. */
  valuePerConversionMinor: string;
  /** Basis points of margin the business wants to keep. 6000 = 60%. */
  targetMarginBps: number;
  /** Total the business is willing to commit across the campaign, minor units. */
  budgetMinor: string;
  /** ISO date. Deals not delivered by then expire and refund. */
  deadline: string;
  /** Handles the business does not want approached. Enforced in code, not prompt. */
  excludeHandles: string[];
  createdAt: string;
}

/* ------------------------------------------------------------ the candidate */

/**
 * What discovery measures.
 *
 * Follower count is in here, but it is never handed to the model on its own: a
 * number with no series behind it is the one signal that reliably produces a
 * confident wrong answer, because it looks like evidence and is not. Reach rate
 * is the field that matters, and it is observed, not assumed.
 */
export interface CandidateMetrics {
  followers: number;
  postsLast90d: number;
  /** Of the last 26 weeks, how many had at least one post. */
  activeWeeksLast26: number;
  /** Observed impressions or views per post, divided by followers. 0..1+. */
  observedReachRate: number;
  medianReplies: number;
  uniqueRepliers90d: number;
  /** 0..1. What share of replies comes from the single most frequent replier. */
  topReplierShare: number;
  /** How many sponsored posts in the last 90 days. High means a post means less. */
  sponsoredPostsLast90d: number;
  followerSlope90d: number;
}

export type CandidateState =
  | "pool"
  | "shortlist"
  | "assessed"
  | "negotiating"
  | "quoted"
  | "declined";

/**
 * A candidate, off-chain.
 *
 * `handle` is the plaintext, and it stays in the local database. Nothing written
 * to a consensus topic, an ENS record or a contract may carry it: the assessment
 * records are public, and a permanent published judgement that a named person's
 * audience is worthless is a harm with no upside to this product. The hash is
 * sufficient for every on-chain purpose, because the only question anyone needs
 * to answer on-chain is "is this the same candidate", not "who is it".
 */
export interface Candidate {
  id: string;
  surface: Surface;
  /** Plaintext. Local database only. */
  handle: string;
  handleHash: HandleHash;
  firstSeenAt: string;
  metrics: CandidateMetrics;
  /** What the creator says they charge, if it is published. Minor units. */
  rateCardMinor: string | null;
  fit: FitScore | null;
  assessment: Assessment | null;
  state: CandidateState;
}

/** The cheap wide pass. One score, one line, no commitment. */
export interface FitScore {
  /** 0..100. How much of this audience is the brief's audience. */
  fit: number;
  reason: string;
  model: string;
  costUsd: string;
}

/* --------------------------------------------------------- the price engine */

/** The conversion rate the agent believes, with the spread it is honest about. */
export interface ConvRateEst {
  /** 0..1 each, low <= mid <= high. */
  low: number;
  mid: number;
  high: number;
}

/**
 * The agent's assessment, published to HCS exactly as it is.
 *
 * Declines are published too, and there are far more of them. A tool that only
 * shows you its picks is showing you a survivor list, and the declines are the
 * part a business can actually check. The record carries a hash rather than a
 * handle for exactly that reason.
 */
export interface Assessment {
  briefId: string;
  handleHash: HandleHash;
  /** 0..100. How much of this audience is the brief's audience. */
  fitScore: number;
  /** Observed, carried through from metrics so the arithmetic is reproducible. */
  reachRate: number;
  /** reachable x fitFraction. People, not followers. */
  relevantAudience: number;
  convRateEst: ConvRateEst;
  confidence: "high" | "medium" | "low";
  /** The hard stop. The most this deal can be worth and still hit target margin. */
  ceilingMinor: string;
  /** Where the agent opens. Never above the ceiling. */
  openAtMinor: string;
  /** <=400 chars, plain language. This is what the business reads on the slate. */
  rationale: string;
  verdict: Verdict;
  reason: ReasonCode;
  decidedAt: string;
  model: string;
  /** The rubric this assessment was made under. A score is meaningless without it. */
  rubricHash: `0x${string}`;
  costUsd: string;
}

/* ---------------------------------------------------------- the negotiation */

export const NEGOTIATION_OUTCOMES = [
  /** Settled at or below the ceiling. */
  "agreed",
  /** They said no. Permanent; never approached again for this brief. */
  "refused",
  /** They held above the ceiling and the agent walked away. */
  "over_ceiling",
  /** Turn cap or deadline reached with no reply. */
  "no_reply",
  /** We stopped: the slate filled, or the brief closed. */
  "withdrawn",
] as const;
export type NegotiationOutcome = (typeof NEGOTIATION_OUTCOMES)[number];

/**
 * One negotiation, and one row of the floor book.
 *
 * `concessionPath` is the sequence of prices actually named, and it is the part
 * that compounds: across hundreds of negotiations it is the only real record of
 * what small creators in a niche accept. The settled figure for an individual
 * creator is never published - only aggregate bands are (see `bands`).
 */
export interface Negotiation {
  briefId: string;
  handleHash: HandleHash;
  /** What the agent opened at, minor units. */
  openedAtMinor: string;
  /** What the creator asked, minor units. */
  askedMinor: string;
  /** Where it settled, or null if it did not. */
  settledMinor: string | null;
  turns: number;
  elapsedSeconds: number;
  outcome: NegotiationOutcome;
  /** sha256 of the transcript. The transcript itself never leaves the local store. */
  transcriptHash: `0x${string}`;
  /** Every price named, in order, minor units. The floor book's raw material. */
  concessionPath: string[];
  closedAt: string;
}

/* ------------------------------------------------------------- the slate */

/** One row of what the business approves or rejects. */
export interface SlateRow {
  handleHash: HandleHash;
  /** Settled price, minor units. */
  priceMinor: string;
  ceilingMinor: string;
  /** Projected conversions at the mid estimate. */
  projectedConversions: number;
  /** priceMinor / projectedConversions, minor units. The headline number. */
  costPerConversionMinor: string;
  convRateEst: ConvRateEst;
  confidence: "high" | "medium" | "low";
  rationale: string;
  /** Handle hashes already on this slate whose audience substantially overlaps. */
  overlapsWith: HandleHash[];
  dealKey: `0x${string}`;
}

/* -------------------------------------------------------------- the ledger */

export const LEDGER_REVENUE = ["commission", "brief_fee"] as const;
export const LEDGER_COST = ["inference", "hcs_submit", "gas", "ens_write", "surface_api"] as const;

export type RevenueCategory = (typeof LEDGER_REVENUE)[number];
export type CostCategory = (typeof LEDGER_COST)[number];

/**
 * One line of the agent's books, with the transaction that produced it.
 *
 * Note what is absent: creator payouts are not a cost line, because Scout never
 * pays a creator from its own balance. The business's money funds the deal and
 * sits in escrow until the post is verified. Scout's only revenue is commission.
 */
export interface LedgerRow {
  kind: "revenue" | "cost";
  category: RevenueCategory | CostCategory;
  amountMinor: string;
  briefId: string | null;
  handleHash: HandleHash | null;
  txId: string | null;
  note: string;
  at: string;
  /** Running net after this row. Maintained here, not recomputed for display. */
  balanceMinor: string;
}
