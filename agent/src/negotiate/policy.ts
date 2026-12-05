import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * The negotiation policy, and the hash of it.
 *
 * Published with every negotiation record for the same reason the rubric hash is
 * published with every assessment: a creator who was approached should be able to
 * check, afterwards, which rules the thing that messaged them was operating
 * under - including the turn cap and the never-contact-again rule. A policy that
 * can be edited silently is a policy that was never a commitment.
 */

const here = path.dirname(fileURLToPath(import.meta.url));

export const POLICY = readFileSync(path.join(here, "policy.md"), "utf8");

export const POLICY_HASH = `0x${createHash("sha256").update(POLICY, "utf8").digest("hex")}` as const;

/** Set `NEGOTIATION_POLICY_HASH` in the environment; a mismatch stops the run. */
export function assertPolicy(expected: string | undefined): void {
  if (!expected) return;
  if (expected.toLowerCase() !== POLICY_HASH.toLowerCase()) {
    throw new Error(
      `Negotiation policy mismatch. Pinned to ${expected}, but the file on disk hashes to ${POLICY_HASH}. ` +
        `Restore the policy or re-pin deliberately - do not message creators under rules nobody agreed to.`,
    );
  }
}
