import { CAMPAIGNS, type CreatorRow } from "@/lib/demo";

/**
 * The candidate pool for a run.
 *
 * A sample pool: the creator profiles from the seeded campaigns. Discovery from
 * the live platforms is not part of this run, so the pool is labelled as a
 * sample everywhere it is shown.
 */

export interface Candidate {
  handle: string;
  surface: CreatorRow["surface"] | "bluesky";
  followers: number;
  reachRate: number;
  rateCardMinor: bigint | null;
  posts: string[];
}

export function samplePool(): Candidate[] {
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const c of CAMPAIGNS.flatMap((k) => k.creators)) {
    if (seen.has(c.handle)) continue;
    seen.add(c.handle);
    out.push({
      handle: c.handle,
      surface: c.surface,
      followers: c.followers,
      reachRate: c.reachRate,
      rateCardMinor: c.rateCardMinor,
      posts: c.lastPosts.map((p) => p.text),
    });
  }
  return out;
}
