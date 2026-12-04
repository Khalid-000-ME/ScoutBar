/**
 * ENS text record keys.
 *
 * ENS is the quote protocol: resolving a name is how a sender - human or agent -
 * learns the price of reaching someone, in what asset, on what chain, under what
 * rules, with what SLA. Nothing here is cosmetic, and nothing is read from a
 * local config at request time.
 *
 * Canonical keys from the agent ENSIPs are used where they exist. The `pail:`
 * prefix is reserved for fields that are genuinely specific to this protocol.
 *
 * Verify the canonical spellings against the ENSIP documents before a mainnet
 * write; the two groups below are kept separate so that an ENSIP rename touches
 * one object and not the whole codebase.
 */

/** Keys defined by the agent ENSIPs (identity, discovery, payment preference). */
export const CANONICAL_KEYS = {
  /** Where the agent answers. */
  endpoint: "agent:endpoint",
  /** MCP manifest, so another team's agent can discover and pay this one. */
  mcp: "agent:mcp",
  /** ENSIP-25: pointer into an on-chain agent registry (ERC-8004). */
  registry: "agent:registry",
  description: "agent:description",
  /** ENSIP-28: accounts this name owns, each with a consent signature. */
  accounts: "agent:accounts",
  /** ENSIP-31: which assets and chains this name accepts payment in. */
  payments: "agent:payments",
} as const;

/** Keys specific to Pail's own quote protocol. */
export const PAIL_KEYS = {
  /** Stake required for a first message, in minor units of `asset`. */
  price: "pail:price",
  /** CAIP-19 asset the stake is denominated in. */
  asset: "pail:asset",
  /** Seconds the judge has before the deposit auto-refunds. */
  sla: "pail:sla",
  /** Semicolon-separated topics this inbox or group is for. */
  topics: "pail:topics",
  /** CAIP-10 address of the escrow holding deposits. */
  escrow: "pail:escrow",
  /** hcs://<chainId>/<topicId> - the public verdict log. */
  verdicts: "pail:verdicts",
  /** Rolling refund rate. The only record the agent key may write. */
  refundRate: "pail:refundrate",
  /** The way in: a t.me link, not a handle. */
  telegram: "pail:telegram",
  /** Group invite link, for group-mode names only. */
  chat: "pail:chat",
  /** The group's rules, verbatim - the judge's instructions, published. */
  rules: "pail:rules",
} as const;

export const ENS_KEYS = { ...CANONICAL_KEYS, ...PAIL_KEYS } as const;

/**
 * The single record the gatekeeper agent's own key is delegated to write.
 *
 * Everything that costs a sender money - price, asset, SLA, topics, rules -
 * stays with the name's owner. The agent may publish how often it refunds and
 * nothing else, and the delegation is what makes that a guarantee rather than a
 * promise.
 */
export const AGENT_WRITABLE_KEYS: readonly string[] = [PAIL_KEYS.refundRate];

export type EnsKey = (typeof ENS_KEYS)[keyof typeof ENS_KEYS];
