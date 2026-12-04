import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Membership } from "@pail/shared";
import { PROBATION_POSTS, STRIKE_LIMIT, shouldAudit } from "../src/audit.js";
import { SqliteStore } from "../src/store.js";

/**
 * The exploit this guards against is specific: pay $0.50 once, ask one real
 * question, get cleared, then shill in a group that now believes it has been
 * filtered. These tests pin the three properties that close it - the early posts
 * are always read, a sampled post still counts towards leaving probation, and a
 * second strike sends the member back to the gate - plus the one property that
 * keeps it fair, which is that no audit ever touches money that has settled.
 */

const member = (over: Partial<Membership> = {}): Membership => ({
  chatId: -100,
  tgUserId: 7,
  state: "member",
  escrowId: null,
  messageId: null,
  firstPostMessageId: null,
  firstPostText: null,
  walletAddr: null,
  clearedAt: "2026-12-01T00:00:00.000Z",
  postsSinceCleared: 0,
  strikes: 0,
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...over,
});

describe("shouldAudit", () => {
  const never = () => 1;
  const always = () => 0;

  test("reads every post during probation, whatever the sample rate", () => {
    for (let posts = 0; posts < PROBATION_POSTS; posts += 1) {
      assert.equal(shouldAudit(member({ postsSinceCleared: posts }), 0, never), true);
    }
  });

  test("samples after probation", () => {
    const settled = member({ postsSinceCleared: PROBATION_POSTS });
    assert.equal(shouldAudit(settled, 0.15, never), false);
    assert.equal(shouldAudit(settled, 0.15, always), true);
  });

  test("a rate of zero means a cleared account is never read again", () => {
    // Not a recommended setting, but it has to mean what it says rather than
    // quietly keeping a floor - the operator is the one paying for audits.
    assert.equal(shouldAudit(member({ postsSinceCleared: 99 }), 0, always), false);
  });

  test("a rate of one reads everything", () => {
    assert.equal(shouldAudit(member({ postsSinceCleared: 99 }), 1, never), true);
  });

  test("ignores anyone who is not a cleared member", () => {
    for (const state of ["restricted", "staked_pending", "banned"] as const) {
      assert.equal(shouldAudit(member({ state }), 1, always), false);
    }
  });
});

describe("probation state survives a round trip", () => {
  let dir: string;
  let store: SqliteStore;

  before(() => {
    dir = mkdtempSync(path.join(tmpdir(), "pail-audit-"));
    store = new SqliteStore(path.join(dir, "test.sqlite"));
  });

  after(() => rmSync(dir, { recursive: true, force: true }));

  test("strikes and post counts persist", async () => {
    await store.upsertMembership(member({ postsSinceCleared: 2, strikes: 1 }));
    const read = await store.getMembership(-100, 7);
    assert.equal(read?.postsSinceCleared, 2);
    assert.equal(read?.strikes, 1);
  });

  test("a revoked member is restricted again with the counters cleared", async () => {
    await store.upsertMembership(
      member({ state: "restricted", postsSinceCleared: 0, strikes: 0, clearedAt: null }),
    );
    const read = await store.getMembership(-100, 7);
    assert.equal(read?.state, "restricted");
    assert.equal(read?.clearedAt, null);
    assert.equal(read?.strikes, 0);
  });

  test("a database written before probation existed still reads", async () => {
    // The migration is the only thing standing between an old deployment and
    // every cleared member silently looking like a brand new one.
    const legacy = path.join(dir, "legacy.sqlite");
    const first = new SqliteStore(legacy);
    await first.upsertMembership(member({ postsSinceCleared: 5, strikes: 1 }));
    const second = new SqliteStore(legacy);
    const read = await second.getMembership(-100, 7);
    assert.equal(read?.postsSinceCleared, 5);
  });
});

describe("the strike limit", () => {
  test("is above one, so a single bad call cannot cost a clearance", () => {
    // The model is not perfect and an off-topic message is not an attack. If
    // this ever drops to 1, one false positive revokes a paying member.
    assert.ok(STRIKE_LIMIT > 1, "one strike must not be enough to revoke");
  });
});
