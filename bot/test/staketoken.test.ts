import { it, describe } from "node:test";
import assert from "node:assert/strict";
import {
  StakeTokenError,
  mintStakeToken,
  stakeUrl,
  verifyStakeToken,
} from "../src/staketoken.js";

/**
 * This token replaces Telegram's `initData`, so it has to carry the same weight:
 * it is the only thing between "this is user 12345 staking into group -100" and
 * anybody editing a URL. The tests below are the properties that makes it safe
 * to believe - a forged or edited token is refused, a token minted by a
 * different bot is refused, and an old one stops working.
 */

const BOT_TOKEN = "123456:AAHtest-token-value";
const CLAIM = { chatId: -1001234567890, tgUserId: 4242 };

describe("stake tokens", () => {
  it("round-trips the claim it was minted with", () => {
    const claim = verifyStakeToken(mintStakeToken(CLAIM, BOT_TOKEN), BOT_TOKEN);
    assert.equal(claim.chatId, CLAIM.chatId);
    assert.equal(claim.tgUserId, CLAIM.tgUserId);
  });

  it("refuses a token whose payload was edited", () => {
    // The whole attack in one test: take your own valid token and rewrite the
    // user id in it. Without the MAC over the payload this would succeed.
    const token = mintStakeToken(CLAIM, BOT_TOKEN);
    const [version, encoded, mac] = token.split(".") as [string, string, string];
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
      tgUserId: number;
    };
    payload.tgUserId = 9999;
    const forged = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    assert.throws(() => verifyStakeToken(`${version}.${forged}.${mac}`, BOT_TOKEN), StakeTokenError);
  });

  it("refuses a token minted by a different bot", () => {
    const token = mintStakeToken(CLAIM, BOT_TOKEN);
    assert.throws(() => verifyStakeToken(token, "999:OTHER"), StakeTokenError);
  });

  it("refuses a truncated signature rather than throwing a length error", () => {
    const token = mintStakeToken(CLAIM, BOT_TOKEN);
    const [version, encoded] = token.split(".") as [string, string];
    assert.throws(() => verifyStakeToken(`${version}.${encoded}.AAAA`, BOT_TOKEN), StakeTokenError);
  });

  it("refuses anything that is not three dotted parts", () => {
    for (const bad of ["", "nonsense", "v1.only-two", "v2.a.b"]) {
      assert.throws(() => verifyStakeToken(bad, BOT_TOKEN), StakeTokenError);
    }
  });

  it("expires", () => {
    const now = 1_765_000_000;
    const token = mintStakeToken(CLAIM, BOT_TOKEN, { ttlSeconds: 60, now: () => now });
    assert.doesNotThrow(() => verifyStakeToken(token, BOT_TOKEN, { now: () => now + 59 }));
    assert.throws(
      () => verifyStakeToken(token, BOT_TOKEN, { now: () => now + 61 }),
      /expired/,
    );
  });
});

describe("the staking link", () => {
  it("puts the token in the fragment, where no server sees it", () => {
    const token = mintStakeToken(CLAIM, BOT_TOKEN);
    const url = stakeUrl("https://pail.example/", token);
    assert.equal(url, `https://pail.example/stake#${token}`);
    assert.ok(!new URL(url).search, "the token must not be in the query string");
  });

  it("is a plain https URL, because a web_app button would break Telegram's rules", () => {
    const url = stakeUrl("https://pail.example", mintStakeToken(CLAIM, BOT_TOKEN));
    assert.ok(url.startsWith("https://"));
  });
});
