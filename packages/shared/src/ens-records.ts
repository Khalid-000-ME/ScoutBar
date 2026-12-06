/**
 * The ENS namespace, and the text record keys under it.
 *
 * The subname is the record, not a label on one. A creator's rate card and
 * payout address live at `<handleHash7>.roster.scoutbar.eth`, and resolving that
 * name is how anybody - a second business, another agent - reads what this
 * creator costs and where to pay them, without asking Scout's database and
 * without trusting Scout's answer.
 *
 * Canonical keys from the agent ENSIPs are used where they exist. The `scout:`
 * prefix is reserved for fields genuinely specific to this product. Verify the
 * canonical spellings against the ENSIP documents before a mainnet write; the
 * two groups are kept separate so an ENSIP rename touches one object.
 */

export const ROOT = "scoutbar.eth";

/** Records on the root name: where everything else about Scout Bar can be checked. */
export const ROOT_KEYS = {
  /** CAIP-10 address of the escrow contract. */
  escrow: "scout:escrow",
  /** hcs:// URIs of the consensus topics. */
  hcsAssess: "scout:hcs:assess",
  hcsDeals: "scout:hcs:deals",
  hcsLedger: "scout:hcs:ledger",
  /** The roster keys a creator's name carries, and the samples needed before a band is published. */
  rosterSchema: "scout:roster:schema",
} as const;
export const ROSTER_ROOT = `roster.${ROOT}`;
export const CAMPAIGNS_ROOT = `campaigns.${ROOT}`;
export const TERMS_NAME = `terms.${ROOT}`;

/** Keys defined by the agent ENSIPs (identity, discovery, payment preference). */
export const CANONICAL_KEYS = {
  /** Where the agent answers. */
  endpoint: "agent:endpoint",
  /** MCP manifest, so another team's agent can submit a brief and read a slate. */
  mcp: "agent:mcp",
  /** ENSIP-25: pointer into an on-chain agent registry (ERC-8004). */
  registry: "agent:registry",
  description: "agent:description",
  /** ENSIP-28: accounts this name owns, each with a consent signature from the account. */
  accounts: "agent:accounts",
  /** ENSIP-31: which assets and chains this name pays and accepts payment in. */
  payments: "agent:payments",
} as const;

/**
 * Keys on a roster name.
 *
 * `priceBand` is the one to look at. It is a band and never the exact figure a
 * creator settled at, because an exact floor published against a creator's own
 * name is a number every future buyer would anchor to - we would be using a
 * creator's cooperation to permanently reduce what they can charge. The band is
 * useful to a buyer and does not do that.
 */
export const SCOUT_KEYS = {
  /** Observed impressions per post over followers. Agent-written, from public data. */
  reachRate: "scout:reachRate",
  /** Of that reach, how many are plausibly in some commercial niche. */
  relevantAudience: "scout:relevantAudience",
  /** Whether engagement looks like it comes from people. */
  engagementAuth: "scout:engagementAuth",
  /** A band, e.g. "40-90". Never an exact settled figure. */
  priceBand: "scout:priceBand",
  /** How many deals this creator has delivered through Scout. */
  deliveries: "scout:deliveries",
  /** Median hours to first reply. What a business actually wants to know. */
  medianResponseHours: "scout:medianResponseHours",
  /** Hash of the standard terms, matching terms.scoutbar.eth. */
  terms: "scout:terms",
  /** Creator's own. How to reach them. */
  contact: "scout:contact",
  /** Creator's own. Where the money goes. */
  payout: "scout:payout",
} as const;

/** Keys on a campaign name: the brief, in public, as of when it was posted. */
export const CAMPAIGN_KEYS = {
  /** Hash of the brief as submitted. Write-once. */
  briefHash: "scout:briefHash",
  /** What counts as a conversion, in the business's words. Write-once. */
  conversionDef: "scout:conversionDef",
  /** Consensus timestamp of the brief. Write-once; this is the date that matters. */
  openedAt: "scout:openedAt",
  /** How many deals the business approved. */
  approved: "scout:approved",
  state: "scout:state",
} as const;

export const ENS_KEYS = { ...CANONICAL_KEYS, ...SCOUT_KEYS, ...CAMPAIGN_KEYS } as const;
export type EnsKey = (typeof ENS_KEYS)[keyof typeof ENS_KEYS];

/**
 * Who may write what, once a name exists.
 *
 * Two things matter in this table. The creator owns the two keys that are about
 * reaching and paying them - those are theirs, and nobody else relies on them.
 * And the write-once keys on a campaign name cannot be touched by anyone,
 * including the agent: a brief hash or an opened-at date that the agent could
 * rewrite would let it manufacture a track record, and a timestamp nobody can
 * manufacture is the entire reason a projection is worth anything.
 */
export const CREATOR_WRITABLE_KEYS = [SCOUT_KEYS.contact, SCOUT_KEYS.payout] as const;

export const AGENT_WRITABLE_KEYS = [
  SCOUT_KEYS.reachRate,
  SCOUT_KEYS.relevantAudience,
  SCOUT_KEYS.engagementAuth,
  SCOUT_KEYS.priceBand,
  SCOUT_KEYS.deliveries,
  SCOUT_KEYS.medianResponseHours,
  CAMPAIGN_KEYS.approved,
  CAMPAIGN_KEYS.state,
] as const;

export const WRITE_ONCE_KEYS = [
  SCOUT_KEYS.terms,
  CAMPAIGN_KEYS.briefHash,
  CAMPAIGN_KEYS.conversionDef,
  CAMPAIGN_KEYS.openedAt,
] as const;

export type Writer = "creator" | "agent" | "owner";

export function canWrite(writer: Writer, key: string): boolean {
  if ((WRITE_ONCE_KEYS as readonly string[]).includes(key)) return false;
  if (writer === "creator") return (CREATOR_WRITABLE_KEYS as readonly string[]).includes(key);
  if (writer === "agent") return (AGENT_WRITABLE_KEYS as readonly string[]).includes(key);
  return true;
}

/**
 * The label.
 *
 * Seven bytes of the hash, which is fourteen hex characters: short enough to
 * read aloud in a demo, long enough that two candidates colliding is not
 * something that happens. The plaintext handle is never part of a name, because
 * a name is public forever and a permanent public record that Scout assessed a
 * specific person is not ours to create.
 */
export const HANDLE_HASH_LABEL_BYTES = 7;

function label(handleHash: string): string {
  const bare = handleHash.startsWith("0x") ? handleHash.slice(2) : handleHash;
  if (bare.length < HANDLE_HASH_LABEL_BYTES * 2) {
    throw new Error(`handleHash is too short to label: ${handleHash}`);
  }
  return bare.slice(0, HANDLE_HASH_LABEL_BYTES * 2).toLowerCase();
}

export function rosterSubname(handleHash: string, root = ROSTER_ROOT): string {
  return `${label(handleHash)}.${root}`;
}

export function campaignSubname(briefId: string, root = CAMPAIGNS_ROOT): string {
  if (!/^[a-z0-9-]{1,32}$/.test(briefId)) {
    throw new Error(`briefId is not a usable ENS label: ${briefId}`);
  }
  return `${briefId}.${root}`;
}

/**
 * A price band from a set of settled prices.
 *
 * Deliberately coarse. Rounds out to the nearest ten so that a band computed
 * over two deals cannot be inverted back into either of them, and refuses to
 * publish anything at all below `minSamples`, because a "band" over one deal is
 * that creator's floor wearing a hyphen.
 */
export const MIN_BAND_SAMPLES = 3;

export function priceBand(
  settledMinor: readonly bigint[],
  minSamples = MIN_BAND_SAMPLES,
): string | null {
  if (settledMinor.length < minSamples) return null;
  const sorted = [...settledMinor].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const step = 10_000_000n; // ten dollars, in USDC minor units (six decimals)
  const lowest = sorted[0] as bigint;
  const highest = sorted[sorted.length - 1] as bigint;
  const lo = (lowest / step) * step;
  const hi = ((highest + step - 1n) / step) * step;
  return `${lo / 1_000_000n}-${hi / 1_000_000n}`;
}
