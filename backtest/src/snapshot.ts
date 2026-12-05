import { readFileSync } from "node:fs";
import { z } from "zod";
import { SURFACES, type Candidate, type CandidateMetrics, type HandleHash } from "@scout/shared";

/**
 * A candidate pool as it looked on a past date.
 *
 * The backtest is the demo, and it is only worth anything if the screener was
 * given exactly what it would have had at the time. So a snapshot is a frozen
 * file, not a query: reconstructed once from archived public data, committed,
 * and never regenerated. A snapshot that can be rebuilt is a snapshot that can
 * be rebuilt *after* seeing the outcomes, and at that point the backtest is a
 * drawing of a target around an arrow.
 *
 * Two fields exist purely to make that checkable by someone who does not trust
 * us: `asOf`, the date the pool is claimed to represent, and `sourcedAt`, when
 * it was actually collected. If `sourcedAt` is after the outcome window opened,
 * the run is contaminated and `loadSnapshot` refuses it.
 */

const metricsSchema: z.ZodType<CandidateMetrics> = z.object({
  followers: z.number().int().min(0),
  postsLast90d: z.number().int().min(0),
  activeWeeksLast26: z.number().int().min(0).max(26),
  medianReplies: z.number().min(0),
  uniqueRepliers90d: z.number().int().min(0),
  topReplierShare: z.number().min(0).max(1),
  followerSlope90d: z.number(),
  engagementSlope90d: z.number(),
});

const entrySchema = z.object({
  handleHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  surface: z.enum(SURFACES),
  firstSeenAt: z.string(),
  metrics: metricsSchema,
  recentPosts: z
    .array(z.object({ at: z.string(), text: z.string(), replies: z.number().int().min(0) }))
    .default([]),
});

export const snapshotSchema = z.object({
  v: z.literal(1),
  /** The date this pool is claimed to represent. */
  asOf: z.string(),
  /** When it was actually collected. */
  sourcedAt: z.string(),
  surface: z.enum(SURFACES),
  /** Where it came from, in enough detail that somebody else could rebuild it. */
  source: z.string(),
  entries: z.array(entrySchema).min(1),
});

export type Snapshot = z.infer<typeof snapshotSchema>;
export type SnapshotEntry = z.infer<typeof entrySchema>;

export function loadSnapshot(file: string): Snapshot {
  const snapshot = snapshotSchema.parse(JSON.parse(readFileSync(file, "utf8")));

  const asOf = Date.parse(snapshot.asOf);
  const sourcedAt = Date.parse(snapshot.sourcedAt);
  if (Number.isNaN(asOf) || Number.isNaN(sourcedAt)) {
    throw new Error(`Snapshot ${file} has an unparseable date.`);
  }

  // A pool collected later than the date it claims to represent has seen some
  // of the future it is about to be scored against.
  if (sourcedAt > asOf) {
    throw new Error(
      `Snapshot ${file} claims to be the pool as of ${snapshot.asOf} but was collected at ` +
        `${snapshot.sourcedAt}. It has seen the outcome window; this run would not be a backtest.`,
    );
  }

  return snapshot;
}

/** The screener's own shape, from a snapshot entry. */
export function toCandidate(entry: SnapshotEntry, surface: Snapshot["surface"]): Candidate {
  return {
    id: entry.handleHash,
    surface: entry.surface ?? surface,
    // Deliberately absent from a snapshot. The backtest runs on hashes end to
    // end, so there is nothing here that could leak into a published record.
    handle: "",
    handleHash: entry.handleHash as HandleHash,
    firstSeenAt: entry.firstSeenAt,
    metrics: entry.metrics,
    pass1: null,
    pass2: null,
    state: "pool",
  };
}
