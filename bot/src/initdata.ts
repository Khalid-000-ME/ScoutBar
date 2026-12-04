import { timingSafeEqual } from "node:crypto";

/**
 * Webhook authenticity.
 *
 * This file used to also verify Telegram Mini App `initData`. That went when the
 * Mini App did: Telegram's blockchain guidelines require a Mini App touching
 * crypto to use TON exclusively through TON Connect, and exempt ordinary bots
 * with no Mini App component, so Pail takes deposits on a plain web page
 * instead. The identity that page needs is minted in `staketoken.ts`.
 *
 * The code is gone rather than left unused on purpose. A working `initData`
 * verifier sitting in the tree is an invitation to add a Mini App back without
 * anyone re-reading the rule that says we cannot have one.
 */

export function verifyWebhookSecret(headerValue: string | undefined, expected: string): boolean {
  if (!expected) return false;
  if (!headerValue) return false;
  const given = Buffer.from(headerValue);
  const want = Buffer.from(expected);
  return given.length === want.length && timingSafeEqual(given, want);
}
