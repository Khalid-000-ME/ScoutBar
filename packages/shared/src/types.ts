import type { ReasonCode, Verdict } from "./reason-codes.js";

/** `keccak256(surface + ":" + normalizedHandle)`. The only form that ever leaves this machine. */
export type HandleHash = `0x${string}`;

/** The public surfaces a candidate can be read from. Public pages and public APIs only. */
export const SURFACES = ["x", "farcaster", "youtube", "twitch"] as const;
export type Surface = (typeof SURFACES)[number];

/**
 * What the screener measures.
 *
 * Follower count is in here, but it is never handed to the model on its own:
 * a number with no series behind it is the one signal that reliably produces a
 * confident wrong answer, because it looks like evidence and is not. Everything
 * here is a rate or a shape over time, except `followers`, which is context.
 */
export interface CandidateMetrics {
  followers: number;
  postsLast90d: number;
  /** Of the last 26 weeks, how many had at least one post. Rhythm, not volume. */
  activeWeeksLast26: number;
  medianReplies: number;
  uniqueRepliers90d: number;
  /** 0..1. What share of replies comes from the single most frequent replier. */
  topReplierShare: number;
  followerSlope90d: number;
  engagementSlope90d: number;
}

export type CandidateState = "pool" | "shortlist" | "offered" | "declined" | "noted" | "lapsed";

/**
 * A candidate, off-chain.
 *
 * `handle` is the plaintext, and it stays in the local database. Nothing that is
 * written to a consensus topic, an ENS record or a contract may carry it: the
 * decision records are public, and a permanent published judgment that a named
 * person is going to fail is a harm with no upside to this product. The hash is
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
  pass1: Pass1Score | null;
  pass2: Decision | null;
  state: CandidateState;
}

/** The cheap wide pass. Scores only, one line of reasoning, no commitment. */
export interface Pass1Score {
  persistence: number;
  ceiling: number;
  reason: string;
  model: string;
  costUsd: string;
}

/**
 * The agent's decision record, published to HCS exactly as it is.
 *
 * Declines are published too, and there are far more of them. A screener that
 * only shows you its picks is showing you a survivor list; the declines are what
 * make the backtest worth reading, and they are the reason the record carries a
 * hash rather than a handle.
 */
export interface Decision {
  handleHash: HandleHash;
  verdict: Verdict;
  reason: ReasonCode;
  /** 0..100. Will this person still be doing this in a year. */
  persistence: number;
  /** 0..100. If they keep going, how far can this get. */
  ceiling: number;
  /** <=400 chars, plain language. Becomes the body of the offer when backing. */
  rationale: string;
  /** Proposed per-period amount, minor units. Zero on a decline. */
  offerStreamMinor: string;
  confidence: "high" | "medium" | "low";
  decidedAt: string;
  model: string;
  /** The rubric this decision was made under. A score is meaningless without it. */
  rubricHash: `0x${string}`;
  costUsd: string;
}

export type NoteState = "none" | "active" | "lapsed" | "assigned" | "boughtout" | "capped";

/**
 * A Backer Note.
 *
 * Two parts, and the split is the whole design. The placement is delivered at
 * signing and survives the creator quitting, because there is nothing left to
 * perform. First refusal is a promise of future cooperation, which is exactly
 * what evaporates when somebody walks away. Part A is what Scout owns; part B is
 * what it trades.
 */
export interface Note {
  handleHash: HandleHash;
  /** Payout address. */
  creator: `0x${string}`;
  /** Consensus timestamp. The field the whole instrument is valued on. */
  openedAt: string;
  lastPaidAt: string | null;
  periodsPaid: number;
  streamMinor: string;
  paidTotalMinor: string;
  /** What Scout has grossed against this note. Drives the cap. */
  earnedTotalMinor: string;
  buyoutMinor: string;
  /** 500 = 5.00x. Once earned exceeds paid by this, the note closes. */
  capMultiple: number;
  /** URL of the delivered permanent credit. Part A. */
  placementUrl: string | null;
  /** Scout, or whoever it has been assigned to. */
  refusalHolder: `0x${string}`;
  state: NoteState;
  /** `<handleHash7>.notes.scout.eth` */
  subname: string | null;
  openTxId: string | null;
}

/** A period payment is gated on a fresh attestation. No attestation, no payment. */
export interface Attestation {
  handleHash: HandleHash;
  period: number;
  /** What was checked: posts in the window, most recent activity. */
  activeWeeks: number;
  postsInWindow: number;
  attestedAt: string;
  /** HCS message id. The gate the contract checks against. */
  attestationId: string;
}

export type PlacementState = "held" | "listed" | "sold" | "delivered";

/** A slot Scout holds and can resell. The revenue line that pays for everything. */
export interface Placement {
  id: string;
  handleHash: HandleHash;
  state: PlacementState;
  /** What an advertiser pays, minor units. */
  priceMinor: string;
  /** What the creator is paid for the post, minor units. */
  creatorPayoutMinor: string;
  buyer: `0x${string}` | null;
  soldAt: string | null;
  deliveredUrl: string | null;
}

export const LEDGER_REVENUE = ["placement_sale", "buyout"] as const;
export const LEDGER_COST = ["stream", "creator_payout", "inference", "hcs_submit", "gas", "ens_write"] as const;

export type RevenueCategory = (typeof LEDGER_REVENUE)[number];
export type CostCategory = (typeof LEDGER_COST)[number];

/** One line of the agent's books, with the transaction that produced it. */
export interface LedgerRow {
  kind: "revenue" | "cost";
  category: RevenueCategory | CostCategory;
  amountMinor: string;
  handleHash: HandleHash | null;
  txId: string | null;
  note: string;
  at: string;
  /** Running net after this row. Maintained here, not recomputed for display. */
  balanceMinor: string;
}
