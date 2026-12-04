import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import type { GroupPolicy, Message } from "@pail/shared";
import { SqliteStore } from "../src/store.js";

/**
 * The membership lifecycle is the product's central promise - pay once, free
 * forever - so it is tested against a real database rather than mocked.
 */

const group: GroupPolicy = {
  chatId: -1001234567890,
  title: "Hedera Builders",
  ensName: "demo.pail.eth",
  ownerTgId: 1,
  stakeMinor: "500000",
  firstMessageOnly: true,
  topics: ["hedera", "smart contracts"],
  rules: "Ask real questions.",
  treasury: "0x0000000000000000000000000000000000000abc",
  slaSeconds: 600,
  createdAt: "2026-12-04T00:00:00.000Z",
};

const message = (overrides: Partial<Message> = {}): Message => ({
  id: "msg-1",
  recipientName: group.ensName,
  recipientAddr: group.treasury,
  senderLabel: "tg:4242",
  senderAddr: "0x00000000000000000000000000000000000000ff",
  subject: null,
  bodyCiphertext: "Y2lwaGVy",
  bodyHash: `0x${"ab".repeat(32)}`,
  stakeAsset: "0x0000000000000000000000000000000000000001",
  stakeAmount: "500000",
  escrowId: "41",
  chainId: 296,
  createdAt: "2026-12-04T10:00:00.000Z",
  slaDeadline: "2026-12-04T10:10:00.000Z",
  verdict: null,
  reasonCode: null,
  reasonText: null,
  confidence: null,
  judgedBy: null,
  judgedAt: null,
  inferenceCostUsd: null,
  hcsSeq: null,
  govTxId: null,
  settleTxHash: null,
  appeal: null,
  ...overrides,
});

let store: SqliteStore;

beforeEach(() => {
  store = new SqliteStore(":memory:");
});

describe("groups", () => {
  it("stores and reads back a group", async () => {
    await store.upsertGroup(group);
    const read = await store.getGroup(group.chatId);
    assert.equal(read?.title, "Hedera Builders");
    assert.deepEqual(read?.topics, ["hedera", "smart contracts"]);
    assert.equal(read?.firstMessageOnly, true);
  });

  it("updates in place rather than duplicating", async () => {
    await store.upsertGroup(group);
    await store.upsertGroup({ ...group, stakeMinor: "750000" });
    assert.equal((await store.listGroups()).length, 1);
    assert.equal((await store.getGroup(group.chatId))?.stakeMinor, "750000");
  });

  it("finds a group by its published name", async () => {
    await store.upsertGroup(group);
    assert.equal((await store.getGroupByEnsName("demo.pail.eth"))?.chatId, group.chatId);
    assert.equal(await store.getGroupByEnsName("nobody.eth"), null);
  });

  it("round-trips a group with no topics", async () => {
    await store.upsertGroup({ ...group, topics: [] });
    assert.deepEqual((await store.getGroup(group.chatId))?.topics, []);
  });
});

describe("membership lifecycle", () => {
  const base = {
    chatId: group.chatId,
    tgUserId: 4242,
    escrowId: null,
    messageId: null,
    firstPostMessageId: null,
    firstPostText: null,
    walletAddr: null,
    clearedAt: null,
    postsSinceCleared: 0,
    strikes: 0,
  };

  it("has no record for a stranger", async () => {
    assert.equal(await store.getMembership(group.chatId, 9999), null);
  });

  it("walks restricted -> staked -> member", async () => {
    await store.upsertMembership({ ...base, state: "restricted", updatedAt: "t0" });
    assert.equal((await store.getMembership(group.chatId, 4242))?.state, "restricted");

    await store.upsertMembership({
      ...base,
      state: "staked_pending",
      escrowId: "41",
      messageId: "msg-1",
      updatedAt: "t1",
    });
    const pending = await store.getMembership(group.chatId, 4242);
    assert.equal(pending?.state, "staked_pending");
    assert.equal(pending?.escrowId, "41");

    await store.upsertMembership({
      ...base,
      state: "member",
      escrowId: "41",
      messageId: "msg-1",
      walletAddr: "0x00000000000000000000000000000000000000ff",
      clearedAt: "t2",
      updatedAt: "t2",
    });
    const cleared = await store.getMembership(group.chatId, 4242);
    assert.equal(cleared?.state, "member");
    assert.equal(cleared?.clearedAt, "t2");
  });

  it("keeps the held post so a refund can restore it", async () => {
    await store.upsertMembership({
      ...base,
      state: "staked_pending",
      firstPostMessageId: 777,
      firstPostText: "a genuine question",
      updatedAt: "t1",
    });
    const held = await store.getMembership(group.chatId, 4242);
    assert.equal(held?.firstPostMessageId, 777);
    assert.equal(held?.firstPostText, "a genuine question");
  });

  it("counts only cleared members", async () => {
    await store.upsertMembership({ ...base, tgUserId: 1, state: "member", updatedAt: "t" });
    await store.upsertMembership({ ...base, tgUserId: 2, state: "member", updatedAt: "t" });
    await store.upsertMembership({ ...base, tgUserId: 3, state: "restricted", updatedAt: "t" });
    await store.upsertMembership({ ...base, tgUserId: 4, state: "banned", updatedAt: "t" });
    assert.equal(await store.countCleared(group.chatId), 2);
  });

  it("keeps membership separate per group", async () => {
    await store.upsertMembership({ ...base, state: "member", updatedAt: "t" });
    await store.upsertMembership({ ...base, chatId: -100999, state: "restricted", updatedAt: "t" });
    assert.equal((await store.getMembership(group.chatId, 4242))?.state, "member");
    assert.equal((await store.getMembership(-100999, 4242))?.state, "restricted");
  });
});

describe("messages", () => {
  it("stores and reads a staked message", async () => {
    await store.insertMessage(message());
    const read = await store.getMessage("msg-1");
    assert.equal(read?.escrowId, "41");
    assert.equal(read?.verdict, null);
  });

  it("finds a message by its escrow id on the right chain", async () => {
    await store.insertMessage(message());
    assert.equal((await store.getMessageByEscrowId("41", 296))?.id, "msg-1");
    // Same escrow id on a different chain is a different deposit entirely.
    assert.equal(await store.getMessageByEscrowId("41", 295), null);
  });

  it("applies a verdict patch without disturbing the rest", async () => {
    await store.insertMessage(message());
    await store.updateMessage("msg-1", {
      verdict: "forfeit",
      reasonCode: "MASS_TEMPLATED",
      reasonText: "Generic.",
      confidence: 0.86,
      settleTxHash: "0xdead",
    });
    const read = await store.getMessage("msg-1");
    assert.equal(read?.verdict, "forfeit");
    assert.equal(read?.reasonCode, "MASS_TEMPLATED");
    assert.equal(read?.confidence, 0.86);
    assert.equal(read?.stakeAmount, "500000");
    assert.equal(read?.bodyHash, `0x${"ab".repeat(32)}`);
  });

  it("round-trips an appeal record", async () => {
    await store.insertMessage(message());
    await store.updateMessage("msg-1", {
      appeal: {
        requestedAt: "t",
        feeAmount: "100000",
        outcome: "overturned",
        judgedBy: "appeal.demo.pail.eth",
        reasonText: "The original call was wrong.",
        resolvedAt: "t2",
      },
    });
    assert.equal((await store.getMessage("msg-1"))?.appeal?.outcome, "overturned");
  });

  it("finds only unjudged messages past their deadline", async () => {
    await store.insertMessage(message({ id: "overdue", escrowId: "1", slaDeadline: "2026-12-04T10:00:00.000Z" }));
    await store.insertMessage(message({ id: "future", escrowId: "2", slaDeadline: "2027-01-01T00:00:00.000Z" }));
    await store.insertMessage(message({ id: "judged", escrowId: "3", slaDeadline: "2026-12-04T10:00:00.000Z" }));
    await store.updateMessage("judged", { verdict: "refund" });

    const overdue = await store.pendingPastDeadline(new Date("2026-12-04T11:00:00.000Z"));
    assert.deepEqual(
      overdue.map((entry) => entry.id),
      ["overdue"],
    );
  });
});

describe("ledger", () => {
  const row = (overrides: Record<string, unknown> = {}) => ({
    seq: "1",
    kind: "revenue" as const,
    ref: "msg-1",
    category: "forfeit",
    amountMinor: "500000",
    balanceAfterMinor: "500000",
    asset: "USDC",
    chainId: 296,
    txHash: "0xabc",
    model: null,
    ts: "2026-12-04T10:00:00.000Z",
    ...overrides,
  });

  it("starts at zero", async () => {
    assert.equal(await store.balanceMinor(), 0n);
  });

  it("tracks the running balance from the most recent row", async () => {
    await store.append(row());
    await store.append(
      row({ seq: "2", kind: "cost", category: "inference", amountMinor: "9720", balanceAfterMinor: "490280" }),
    );
    assert.equal(await store.balanceMinor(), 490_280n);
  });

  it("returns rows most recent first", async () => {
    await store.append(row({ ref: "a" }));
    await store.append(row({ ref: "b" }));
    assert.deepEqual((await store.rows()).map((entry) => entry.ref), ["b", "a"]);
  });

  it("keeps a row whose consensus sequence number is missing", async () => {
    // An HCS submit can fail without losing the local accounting; the gap is
    // visible rather than hidden.
    await store.append(row({ seq: null }));
    assert.equal((await store.rows())[0]?.seq, null);
  });
});
