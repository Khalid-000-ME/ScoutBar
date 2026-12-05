import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Every live call the app makes against the chain, kept on disk.
 *
 * The simulation scripts and the Approve button both go through /api/live,
 * and every step lands here - hash, resulting state, or the revert reason -
 * so the Runs page shows exactly what happened, as it happens.
 */

export interface RunStep {
  action: string;
  at: string;
  hash?: string;
  status?: string;
  state?: string;
  error?: string;
  /** A call the script expected the contract to refuse. */
  expectFail?: boolean;
}

export interface Run {
  run: string;
  campaign: string;
  label?: string;
  startedAt: string;
  state: string;
  priceMinor?: string;
  escrowHolds?: string;
  creatorHas?: string;
  steps: RunStep[];
}

const FILE = join(process.cwd(), "data", "runs.json");

export function allRuns(): Run[] {
  try {
    return (JSON.parse(readFileSync(FILE, "utf8")) as Run[]).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  } catch {
    return [];
  }
}

export const runsFor = (campaign: string) => allRuns().filter((r) => r.campaign === campaign);

export function record(
  run: string,
  meta: { campaign?: string; label?: string },
  step: RunStep,
  after?: { state?: string; priceMinor?: string; escrowHolds?: string; creatorHas?: string },
) {
  const runs = allRuns();
  let r = runs.find((x) => x.run === run);
  if (!r) {
    r = { run, campaign: meta.campaign ?? "tinybase-dec", label: meta.label, startedAt: step.at, state: "none", steps: [] };
    runs.push(r);
  }
  if (meta.label) r.label = meta.label;
  r.steps.push(step);
  if (after?.state) r.state = after.state;
  if (after?.priceMinor) r.priceMinor = after.priceMinor;
  if (after?.escrowHolds) r.escrowHolds = after.escrowHolds;
  if (after?.creatorHas) r.creatorHas = after.creatorHas;
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(runs, null, 2));
}
