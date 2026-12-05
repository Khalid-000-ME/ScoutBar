import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * The rubric, and the hash of it.
 *
 * Every assessment is published with this hash, and the reason is the conversion
 * projection. A projection is only worth anything if it provably predates the
 * outcome *and* the rules it was made under provably predate the outcome too.
 * Publishing the hash alongside the consensus timestamp is what makes "this was
 * judged under these rules, before we knew" checkable rather than asserted.
 *
 * Read from disk rather than inlined as a string, so the file a reviewer opens
 * is literally the file the model was given.
 */

const here = path.dirname(fileURLToPath(import.meta.url));

export const RUBRIC = readFileSync(path.join(here, "rubric.md"), "utf8");

/** keccak would need a dependency here for no benefit; this hash is never on-chain. */
export const RUBRIC_HASH = `0x${createHash("sha256").update(RUBRIC, "utf8").digest("hex")}` as const;

/**
 * Guards against the rubric drifting from the one a run was pinned to.
 *
 * A campaign passes the hash it expects. If somebody edits the rubric mid-run
 * the process stops, rather than producing a slate that is half under one set of
 * rules and half under another.
 */
export function assertRubric(expected: string | undefined): void {
  if (!expected) return;
  if (expected.toLowerCase() !== RUBRIC_HASH.toLowerCase()) {
    throw new Error(
      `Rubric mismatch. Pinned to ${expected}, but the file on disk hashes to ${RUBRIC_HASH}. ` +
        `Either restore the rubric or re-pin deliberately - do not run a campaign across two versions.`,
    );
  }
}
