import type { ReasonCode, Verdict } from "./reason-codes.js";

export type MessageId = string;

/**
 * A staked message, off-chain.
 *
 * The body is stored encrypted and only its keccak hash goes on-chain, so the
 * commitment is public and verifiable while the text stays between the sender,
 * the recipient and the judge.
 */
export interface Message {
  id: MessageId;
  /** "demo.pail.eth" - the name whose records priced this message. */
  recipientName: string;
  recipientAddr: `0x${string}`;
  /**
   * How the sender is identified in public. An ENS name, an ERC-8004 agent id,
   * an address, or `tg:<userId>` when they arrived through Telegram.
   */
  senderLabel: string;
  senderAddr: `0x${string}` | null;
  subject: string | null;
  bodyCiphertext: string;
  /** keccak256 of the ciphertext. The on-chain commitment. */
  bodyHash: `0x${string}`;
  stakeAsset: `0x${string}`;
  stakeAmount: string;
  escrowId: string;
  chainId: number;
  createdAt: string;
  slaDeadline: string;

  verdict: Verdict | null;
  reasonCode: ReasonCode | null;
  /** Shown to the sender verbatim. */
  reasonText: string | null;
  confidence: number | null;
  judgedBy: string | null;
  judgedAt: string | null;
  inferenceCostUsd: string | null;
  /** HCS consensus sequence number of the published verdict. */
  hcsSeq: string | null;
  /** Bloxchain transaction id that authorised the settlement. */
  govTxId: string | null;
  settleTxHash: string | null;

  appeal: Appeal | null;
}

export interface Appeal {
  requestedAt: string;
  feeAmount: string;
  outcome: "upheld" | "overturned" | null;
  judgedBy: string | null;
  reasonText: string | null;
  resolvedAt: string | null;
}

/** A Telegram group running Pail as its gatekeeper. */
export interface GroupPolicy {
  /** Negative, as Telegram numbers supergroups. */
  chatId: number;
  title: string;
  ensName: string;
  /** Who approves treasury payouts and cancels held forfeits. */
  ownerTgId: number;
  stakeMinor: string;
  /**
   * True means the stake is an onboarding cost, charged once. This is what
   * separates Pail from a toll: cleared members pay nothing, ever again.
   */
  firstMessageOnly: boolean;
  topics: string[];
  /** Fed to the judge verbatim, and published at `pail:rules`. */
  rules: string;
  /** Bloxchain governed Account. Earns the forfeits, cannot spend them alone. */
  treasury: `0x${string}`;
  slaSeconds: number;
  createdAt: string;
}

export type MembershipState = "restricted" | "staked_pending" | "member" | "banned";

/**
 * A member's standing in one group.
 *
 * The wallet is the identity that pays; the Telegram id is the identity that
 * posts. The mapping between them is what makes "paid once, free forever"
 * possible, and it is also why the mapping never leaves this table: HCS carries
 * the body hash and the verdict, never the Telegram user id.
 */
export interface Membership {
  chatId: number;
  tgUserId: number;
  state: MembershipState;
  escrowId: string | null;
  messageId: MessageId | null;
  /** Kept so a refunded post can be restored after being deleted. */
  firstPostMessageId: number | null;
  firstPostText: string | null;
  walletAddr: `0x${string}` | null;
  clearedAt: string | null;
  updatedAt: string;
}

export interface LedgerRow {
  seq: string | null;
  kind: "revenue" | "cost";
  ref: string;
  category: string;
  amountMinor: string;
  balanceAfterMinor: string;
  asset: string;
  chainId: number | null;
  txHash: string | null;
  model: string | null;
  ts: string;
}

export interface AgentStats {
  name: string;
  verdictCount: number;
  refundCount: number;
  forfeitCount: number;
  /** Rolling over the most recent window, which is what gets published to ENS. */
  refundRate: number | null;
  revenueMinor: string;
  costMinor: string;
  netMinor: string;
}
