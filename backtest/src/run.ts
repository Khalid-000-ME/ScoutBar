import { writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { assertRubric, pass1, pass2, shortlist, RUBRIC_HASH } from "@scout/agent";
import type { Decision } from "@scout/shared";
import { loadSnapshot, toCandidate } from "./snapshot.js";
import { loadOutcomes, score } from "./outcomes.js";
import { render } from "./report.js";

/**
 * The backtest.
 *
 * Freeze the rubric, run the real screener against a pool as it looked a year
 * ago, then fetch what happened. The order matters and is enforced: the rubric
 * hash is pinned before the first call, and `loadSnapshot` refuses a pool that
 * was collected after the outcome window opened. Without both, this is a
 * demonstration that the rubric can be fitted to a known answer.
 *
 * Usage:
 *   tsx src/run.ts <snapshot.json> <outcomes.json> [decisions-out.json]
 *
 * Pin the rubric with RUBRIC_HASH in the environment to make the run refuse to
 * start if the file has been touched since.
 */
async function main(): Promise<void> {
  const [snapshotFile, outcomesFile, decisionsOut] = process.argv.slice(2);
  if (!snapshotFile || !outcomesFile) {
    throw new Error("usage: tsx src/run.ts <snapshot.json> <outcomes.json> [decisions-out.json]");
  }

  assertRubric(process.env.RUBRIC_HASH);
  console.log(`rubric ${RUBRIC_HASH}`);

  const snapshot = loadSnapshot(snapshotFile);
  console.log(`pool    ${snapshot.entries.length} candidates as of ${snapshot.asOf}`);
  console.log(`source  ${snapshot.source}`);
  console.log("");

  const client = new Anthropic();
  const parse = client.beta.messages.parse.bind(client.beta.messages);

  const candidates = snapshot.entries.map((entry) => ({
    entry,
    candidate: toCandidate(entry, snapshot.surface),
  }));

  // Pass 1: score everything cheaply.
  let wideCacheReads = 0;
  for (const item of candidates) {
    const { score: s, cacheReads } = await pass1({ client: { parse } }, item.candidate);
    item.candidate.pass1 = s;
    wideCacheReads += cacheReads;
  }

  const short = shortlist(candidates.map((c) => c.candidate));
  console.log(`shortlist ${short.length} of ${candidates.length}`);

  // Pass 2: decide on the survivors.
  const decisions: Decision[] = [];
  let deepCacheReads = 0;
  for (const candidate of short) {
    const entry = candidates.find((c) => c.candidate.handleHash === candidate.handleHash)?.entry;
    if (!entry) continue;

    const { decision, cacheReads } = await pass2({ client: { parse } }, candidate.handleHash, {
      candidate,
      recentPosts: entry.recentPosts,
      alreadyNoted: false,
      inbound: false,
      standardStreamMinor: process.env.STANDARD_STREAM_MINOR ?? "5000000",
    });
    decisions.push(decision);
    deepCacheReads += cacheReads;
  }

  // If this is zero the prompt has a silent invalidator and every cost figure
  // quoted anywhere about this project is wrong.
  if (candidates.length > 1 && wideCacheReads === 0) {
    console.warn("WARNING: the wide pass never read from cache. The rubric block is not being cached.");
  }
  if (short.length > 1 && deepCacheReads === 0) {
    console.warn("WARNING: the deep pass never read from cache.");
  }

  if (decisionsOut) {
    writeFileSync(decisionsOut, JSON.stringify(decisions, null, 2));
    console.log(`decisions written to ${decisionsOut}`);
  }

  const outcomes = loadOutcomes(outcomesFile, snapshot.asOf);
  console.log("");
  console.log(render(score(decisions, outcomes)));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
