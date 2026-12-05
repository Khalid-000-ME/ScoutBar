import { priceBand, type HandleHash, type Negotiation } from "@scout/shared";

/**
 * The floor book.
 *
 * Worthless in week one and the only durable asset this product has. Scout owns
 * no inventory and has no exclusive relationships; what it accumulates is a
 * record of what small creators in a given niche actually accept, which is a
 * thing that exists nowhere else because every other party to these
 * negotiations is a brand that does three of them a year.
 *
 * Two uses, and the second is the business:
 *
 *  1. Opening offers get better. A second brief in the same niche opens where
 *     the first one settled rather than guessing, which is most of why campaign
 *     two costs a third of campaign one.
 *  2. The published index. Aggregate accepted-price bands per niche are the only
 *     real source of promo pricing anyone can look up.
 *
 * What is published is always a band over several deals. What stays private is
 * any individual creator's floor, and specifically the concession path - the
 * figures named on the way to a settlement - because that is what reveals where
 * a particular person would have stopped. Using a creator's cooperation to
 * permanently reduce what they can charge would be a straightforward betrayal of
 * the people this product depends on.
 */

export interface FloorBookEntry {
  niche: string;
  negotiation: Negotiation;
}

export interface NicheBand {
  niche: string;
  /** How many settled deals the band is computed over. */
  samples: number;
  /** A coarse band in whole dollars, or null below the publication threshold. */
  band: string | null;
  medianMinor: bigint | null;
  /** Of everyone approached in this niche, the share who agreed. */
  agreeRate: number;
  /** Of everyone approached, the share who held above our ceiling. */
  overCeilingRate: number;
}

export class FloorBook {
  private readonly entries: FloorBookEntry[] = [];
  private readonly refused = new Set<HandleHash>();

  /**
   * Record one closed negotiation.
   *
   * Every outcome, not only the agreements. A book of agreements is a survivor
   * list: it would tell us what people accept and nothing about how often they
   * refuse, which is half of what an opening offer needs to know.
   */
  record(niche: string, negotiation: Negotiation): void {
    this.entries.push({ niche, negotiation });
    if (negotiation.outcome === "refused") {
      this.refused.add(negotiation.handleHash);
    }
  }

  /** A no is permanent, across this brief and every later one. */
  hasRefused(handleHash: HandleHash): boolean {
    return this.refused.has(handleHash);
  }

  optedOut(): ReadonlySet<string> {
    return this.refused as ReadonlySet<string>;
  }

  /**
   * Where to open in a niche we have worked before.
   *
   * The median settled price, not the minimum. Opening at the lowest figure
   * anybody ever accepted is how a tool that was useful to creators becomes a
   * tool that grinds them, and it is also just a worse opening: it reads as
   * insulting and costs turns.
   */
  suggestedOpenMinor(niche: string): bigint | null {
    const settled = this.settledIn(niche);
    if (settled.length === 0) return null;
    return median(settled);
  }

  settledIn(niche: string): bigint[] {
    return this.entries
      .filter((e) => e.niche === niche && e.negotiation.settledMinor !== null)
      .map((e) => BigInt(e.negotiation.settledMinor as string));
  }

  /** The published index. One row per niche. */
  bands(): NicheBand[] {
    const niches = [...new Set(this.entries.map((e) => e.niche))].sort();
    return niches.map((niche) => {
      const all = this.entries.filter((e) => e.niche === niche);
      const settled = this.settledIn(niche);
      return {
        niche,
        samples: settled.length,
        band: priceBand(settled),
        medianMinor: settled.length > 0 ? median(settled) : null,
        agreeRate: share(all, "agreed"),
        overCeilingRate: share(all, "over_ceiling"),
      };
    });
  }
}

function share(entries: readonly FloorBookEntry[], outcome: string): number {
  if (entries.length === 0) return 0;
  return entries.filter((e) => e.negotiation.outcome === outcome).length / entries.length;
}

function median(values: readonly bigint[]): bigint {
  const sorted = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const mid = sorted.length >> 1;
  if (sorted.length % 2 === 1) return sorted[mid] as bigint;
  return ((sorted[mid - 1] as bigint) + (sorted[mid] as bigint)) / 2n;
}
