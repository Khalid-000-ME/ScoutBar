import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Proving who is staking, without a Mini App.
 *
 * Telegram's blockchain guidelines require any Mini App that touches crypto to
 * use TON exclusively and to connect wallets only through TON Connect. Pail
 * settles in USDC on Hedera, so a Mini App is not an option. The same guidelines
 * exempt ordinary bots with no Mini App component, which is what Pail is: the
 * bot sends a plain https link and the staking happens in the user's browser,
 * outside Telegram's Mini App surface entirely.
 *
 * That costs us `initData`, the Mini App's signed identity payload, so the bot
 * mints its own. The DM is already an authenticated channel - Telegram delivered
 * it to that account and nobody else - so a token minted into that DM carries
 * the same claim, signed by the only party that could have sent it.
 *
 *   v1.<base64url payload>.<base64url hmac>
 *
 * The key is derived from the bot token rather than configured separately, the
 * way Telegram derives the initData key. The bot token is already the bot's root
 * secret; a second secret to lose would not add anything.
 *
 * Deliberately not here: single use. The token says "this account asked to stake
 * in this group", and replaying it can only ask the same question again. What
 * stops a second deposit is the membership state machine, which refuses to move
 * anyone out of `restricted` twice. Short expiry limits the window for a token
 * leaked out of a screenshot or a shoulder-surfed URL.
 */

export class StakeTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StakeTokenError";
  }
}

export interface StakeClaim {
  chatId: number;
  tgUserId: number;
  /** Seconds since the epoch, after which the token is refused. */
  expiresAt: number;
}

const DEFAULT_TTL_SECONDS = 900;

const b64url = (input: Buffer): string => input.toString("base64url");

const signingKey = (botToken: string): Buffer =>
  createHmac("sha256", "PailStakeToken").update(botToken).digest();

export function mintStakeToken(
  claim: { chatId: number; tgUserId: number },
  botToken: string,
  options: { ttlSeconds?: number; now?: () => number } = {},
): string {
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));
  const payload: StakeClaim = {
    chatId: claim.chatId,
    tgUserId: claim.tgUserId,
    expiresAt: now() + (options.ttlSeconds ?? DEFAULT_TTL_SECONDS),
  };
  const encoded = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  const mac = b64url(createHmac("sha256", signingKey(botToken)).update(encoded).digest());
  return `v1.${encoded}.${mac}`;
}

export function verifyStakeToken(
  token: string,
  botToken: string,
  options: { now?: () => number } = {},
): StakeClaim {
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new StakeTokenError("Malformed stake token.");
  }
  const [, encoded, mac] = parts as [string, string, string];

  const expected = Buffer.from(
    createHmac("sha256", signingKey(botToken)).update(encoded).digest(),
  );
  const got = Buffer.from(mac, "base64url");

  // Length first: timingSafeEqual throws on a mismatch rather than returning
  // false, and a thrown length error is itself a (very coarse) oracle.
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) {
    throw new StakeTokenError("Stake token signature does not verify.");
  }

  let claim: StakeClaim;
  try {
    claim = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as StakeClaim;
  } catch {
    throw new StakeTokenError("Stake token payload is not readable.");
  }

  if (
    typeof claim.chatId !== "number" ||
    typeof claim.tgUserId !== "number" ||
    typeof claim.expiresAt !== "number"
  ) {
    throw new StakeTokenError("Stake token payload is incomplete.");
  }

  if (claim.expiresAt <= now()) {
    throw new StakeTokenError("Stake token has expired. Ask the bot for a new link.");
  }

  return claim;
}

/**
 * The link the bot DMs. A plain https URL, never a `web_app` button.
 *
 * The token rides in the fragment rather than the query string. A fragment is
 * never sent to the server by the browser, so it stays out of access logs, out
 * of the Referer header on any third-party asset the page loads, and out of
 * anything in front of the origin. The page reads it from `location.hash` and
 * posts it back over TLS when it has a deposit to report.
 */
export function stakeUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/$/, "")}/stake#${token}`;
}
