import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { keccak256, toHex } from "viem";

/**
 * Message body handling.
 *
 * What goes on-chain is `keccak256(ciphertext)` and nothing else. That is enough
 * to prove afterwards that the text judged was the text sent - neither the
 * sender nor the operator can swap it later - without putting a stranger's
 * message in public forever.
 *
 * The commitment is over the *ciphertext* rather than the plaintext on purpose:
 * committing to the plaintext hash would let anyone holding a guess at the
 * message confirm it by hashing, which for short messages ("hi", a wallet
 * address, a name) is no protection at all.
 */

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

export interface SealedBody {
  /** base64 of iv || authTag || ciphertext. */
  ciphertext: string;
  /** keccak256 of the base64 ciphertext. The on-chain commitment. */
  bodyHash: `0x${string}`;
}

function keyFrom(secret: string): Buffer {
  const key = Buffer.from(secret, "base64");
  if (key.length !== 32) {
    throw new Error("MESSAGE_ENCRYPTION_KEY must be 32 bytes, base64-encoded. Generate one with: openssl rand -base64 32");
  }
  return key;
}

export function sealBody(plaintext: string, secret: string): SealedBody {
  const key = keyFrom(secret);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const ciphertext = Buffer.concat([iv, authTag, encrypted]).toString("base64");
  return { ciphertext, bodyHash: keccak256(toHex(ciphertext)) };
}

export function openBody(ciphertext: string, secret: string): string {
  const key = keyFrom(secret);
  const raw = Buffer.from(ciphertext, "base64");
  const iv = raw.subarray(0, IV_BYTES);
  const authTag = raw.subarray(IV_BYTES, IV_BYTES + 16);
  const encrypted = raw.subarray(IV_BYTES + 16);

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  // A tampered ciphertext fails here rather than decrypting to garbage, which
  // matters because the output of this feeds a judgment.
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

/** Verify a stored body against the commitment that went on-chain. */
export function bodyMatchesCommitment(ciphertext: string, bodyHash: string): boolean {
  return keccak256(toHex(ciphertext)).toLowerCase() === bodyHash.toLowerCase();
}

/**
 * Hash of the published reason, written into the escrow alongside the verdict.
 *
 * It pins the explanation to the settlement: the reason text in the HCS log can
 * be shown to be the one the money moved on, rather than a story told later.
 */
export function reasonHash(input: { reasonCode: string; reasonText: string }): `0x${string}` {
  return keccak256(toHex(`${input.reasonCode}:${input.reasonText}`));
}
