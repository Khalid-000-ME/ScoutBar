import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * The rubric, and the hash of it.
 *
 * Every decision is published with this hash. The reason is the backtest: a
 * screener that can be tuned against outcomes and then presented as though it
 * had been fixed in advance is not a backtest, it is a drawing of a target
 * around an arrow. Freezing the rubric and publishing its hash with each
 * decision is what makes the claim "this was decided under these rules, before
 * we knew" checkable rather than asserted.
 *
 * Read from disk rather than inlined as a string so the file a reviewer opens
 * is literally the file the model was given.
 */

const here = path.dirname(fileURLToPath(import.meta.url));

export const RUBRIC = readFileSync(path.join(here, "rubric.md"), "utf8");

/** keccak would need a dependency here for no benefit; this hash is never on-chain. */
export const RUBRIC_HASH = `0x${createHash("sha256").update(RUBRIC, "utf8").digest("hex")}` as const;

/**
 * Guards against the rubric drifting from the one a run was pinned to.
 *
 * The sweep and the backtest both pass the hash they expect. If someone edits
 * the rubric mid-run the process stops, rather than producing a set of
 * decisions that are half under one set of rules and half under another.
 */
export function assertRubric(expected: string | undefined): void {
  if (!expected) return;
  if (expected.toLowerCase() !== RUBRIC_HASH.toLowerCase()) {
    throw new Error(
      `Rubric mismatch. Pinned to ${expected}, but the file on disk hashes to ${RUBRIC_HASH}. ` +
        `Either restore the rubric or re-pin deliberately - do not run a sweep across two versions.`,
    );
  }
}
