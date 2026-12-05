/**
 * ENS text record keys.
 *
 * The subname is the product, not a label on it. A note lives at
 * `<handleHash7>.notes.scout.eth`, resolving it is how an advertiser reads the
 * contract and checks the acquisition date, and assigning the right to a third
 * party *is* transferring that subname. Nothing here is cosmetic and nothing is
 * read from a local config at request time.
 *
 * Canonical keys from the agent ENSIPs are used where they exist. The `scout:`
 * prefix is reserved for fields genuinely specific to this instrument. Verify
 * the canonical spellings against the ENSIP documents before a mainnet write;
 * the two groups are kept separate so an ENSIP rename touches one object.
 */

/** Keys defined by the agent ENSIPs (identity, discovery, payment preference). */
export const CANONICAL_KEYS = {
  /** Where the agent answers. */
  endpoint: "agent:endpoint",
  /** MCP manifest, so another team's agent can query the register and buy a placement. */
  mcp: "agent:mcp",
  /** ENSIP-25: pointer into an on-chain agent registry (ERC-8004). */
  registry: "agent:registry",
  description: "agent:description",
  /** ENSIP-28: accounts this name owns, each with a consent signature from the account. */
  accounts: "agent:accounts",
  /** ENSIP-31: which assets and chains this name pays and accepts payment in. */
  payments: "agent:payments",
} as const;

/** Keys specific to a Backer Note. */
export const SCOUT_KEYS = {
  /** ISO 8601 plus the HCS consensus timestamp. Write-once. */
  openedAt: "scout:openedAt",
  /** Per-period amount in USDC minor units. Write-once. */
  streamMinor: "scout:streamMinor",
  /** 500 = 5.00x. Write-once. */
  capMultiple: "scout:capMultiple",
  /** URL of the delivered permanent credit. Part A of the note. */
  placement: "scout:placement",
  /** active | assigned | lapsed | boughtout */
  refusal: "scout:refusal",
  /** Current buyout price, minor units. */
  buyoutMinor: "scout:buyoutMinor",
  /** Hash of the standard contract text, matching terms.scout.eth. */
  terms: "scout:terms",
  contact: "scout:contact",
  payout: "scout:payout",
} as const;

export const ENS_KEYS = { ...CANONICAL_KEYS, ...SCOUT_KEYS } as const;
export type EnsKey = (typeof ENS_KEYS)[keyof typeof ENS_KEYS];

/**
 * Who may write what, after the note exists.
 *
 * The three write-once keys are the point of this table. The acquisition date
 * and the price are the two facts a buyer has to be able to trust, so neither
 * the creator nor the agent can touch them once the note is open - not by
 * policy, by the resolver's own access control. An agent that could rewrite
 * `openedAt` could manufacture a track record, and a date nobody can
 * manufacture is the only reason a held right is sellable at all.
 *
 * The creator keeps the two keys that are about reaching and paying them, which
 * are theirs to change and affect nothing anybody else relies on.
 */
export const CREATOR_WRITABLE_KEYS = [SCOUT_KEYS.contact, SCOUT_KEYS.payout] as const;

export const AGENT_WRITABLE_KEYS = [SCOUT_KEYS.refusal, SCOUT_KEYS.buyoutMinor] as const;

export const WRITE_ONCE_KEYS = [
  SCOUT_KEYS.openedAt,
  SCOUT_KEYS.streamMinor,
  SCOUT_KEYS.capMultiple,
] as const;

export type Writer = "creator" | "agent" | "owner";

export function canWrite(writer: Writer, key: string): boolean {
  if ((WRITE_ONCE_KEYS as readonly string[]).includes(key)) return false;
  if (writer === "creator") return (CREATOR_WRITABLE_KEYS as readonly string[]).includes(key);
  if (writer === "agent") return (AGENT_WRITABLE_KEYS as readonly string[]).includes(key);
  return true;
}

/**
 * The note's subname.
 *
 * Seven bytes of the hash, which is fourteen hex characters: short enough to
 * read aloud in a demo, long enough that two candidates colliding is not
 * something that happens. The plaintext handle is never part of a name, because
 * a name is public forever and a permanent public record that Scout considered
 * a specific person is not ours to create.
 */
export const HANDLE_HASH_LABEL_BYTES = 7;

export function noteSubname(handleHash: string, root = "notes.scout.eth"): string {
  const bare = handleHash.startsWith("0x") ? handleHash.slice(2) : handleHash;
  if (bare.length < HANDLE_HASH_LABEL_BYTES * 2) {
    throw new Error(`handleHash is too short to label: ${handleHash}`);
  }
  return `${bare.slice(0, HANDLE_HASH_LABEL_BYTES * 2).toLowerCase()}.${root}`;
}
