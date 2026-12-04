import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Telegram Mini App `initData` verification.
 *
 * The Mini App runs in the sender's browser, and the only thing standing between
 * "this is user 12345" and anybody typing `?user=12345` into a URL is this
 * check. It runs server-side, against the bot token, every time. Nothing the
 * client claims about who it is is trusted before this passes.
 *
 * Telegram's scheme:
 *   1. Take every field except `hash`, sort them by key, join as `k=v` with \n.
 *   2. secret = HMAC-SHA256(key = "WebAppData", message = bot token)
 *   3. expected = HMAC-SHA256(key = secret, message = the string from step 1)
 *   4. Compare with the supplied `hash` in constant time.
 *
 * Note the key/message order in step 2 - it is the reverse of what reads
 * naturally, and getting it backwards produces a check that rejects every real
 * request while accepting nothing, which looks like a Telegram problem rather
 * than a bug here.
 */

export interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface VerifiedInitData {
  user: TelegramUser;
  /** `start_param` from the deep link. Carries the chat id for a group join. */
  startParam: string | null;
  authDate: Date;
  queryId: string | null;
}

export class InitDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InitDataError";
  }
}

/**
 * How old an `initData` payload may be.
 *
 * It bounds replay: a payload captured from somebody's browser stops working
 * after this. An hour is long enough for a person to open the Mini App, find
 * their wallet, approve a transaction and come back, and short enough that a
 * leaked URL is not a standing credential.
 */
export const DEFAULT_MAX_AGE_SECONDS = 3600;

export function verifyInitData(
  initData: string,
  botToken: string,
  options: { maxAgeSeconds?: number; now?: Date } = {},
): VerifiedInitData {
  if (!botToken) throw new InitDataError("No bot token configured, so nothing can be verified.");
  if (!initData) throw new InitDataError("Missing initData.");

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) throw new InitDataError("initData carries no hash.");

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === "hash") continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join("\n");

  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(dataCheckString).digest("hex");

  // Constant-time compare. A length mismatch is rejected before the comparison,
  // because timingSafeEqual throws on unequal lengths.
  const given = Buffer.from(hash, "hex");
  const want = Buffer.from(expected, "hex");
  if (given.length !== want.length || !timingSafeEqual(given, want)) {
    throw new InitDataError("initData hash does not match. Treat this request as forged.");
  }

  const authDateRaw = params.get("auth_date");
  if (!authDateRaw) throw new InitDataError("initData carries no auth_date.");
  const authDate = new Date(Number(authDateRaw) * 1000);
  if (Number.isNaN(authDate.getTime())) throw new InitDataError("initData auth_date is not a timestamp.");

  const maxAge = options.maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS;
  const now = options.now ?? new Date();
  const ageSeconds = (now.getTime() - authDate.getTime()) / 1000;
  if (ageSeconds > maxAge) {
    throw new InitDataError(`initData is ${Math.round(ageSeconds)}s old, past the ${maxAge}s window.`);
  }
  // A payload dated in the future means a clock problem or a forgery attempt;
  // either way it is not something to accept. A minute of tolerance covers
  // ordinary drift.
  if (ageSeconds < -60) throw new InitDataError("initData is dated in the future.");

  const userRaw = params.get("user");
  if (!userRaw) throw new InitDataError("initData carries no user.");

  let user: TelegramUser;
  try {
    user = JSON.parse(userRaw) as TelegramUser;
  } catch {
    throw new InitDataError("initData user is not valid JSON.");
  }
  if (typeof user.id !== "number") throw new InitDataError("initData user has no numeric id.");

  return {
    user,
    startParam: params.get("start_param"),
    authDate,
    queryId: params.get("query_id"),
  };
}

/**
 * Reject a webhook that did not come from Telegram.
 *
 * Telegram echoes the secret token set with `setWebhook` in this header. Without
 * the check, the webhook URL is an open endpoint that anybody can post fake
 * joins and fake messages to - which, in a system where a message triggers a
 * judgment that moves money, is the whole attack.
 */
export function verifyWebhookSecret(headerValue: string | undefined, expected: string): boolean {
  if (!expected) return false;
  if (!headerValue) return false;
  const given = Buffer.from(headerValue);
  const want = Buffer.from(expected);
  return given.length === want.length && timingSafeEqual(given, want);
}
