import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { HandleHash, LedgerRow, Note } from "@scout/shared";
import { handle, type Store } from "../src/routes.js";

const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as HandleHash;

const note = (n: number, openedAt: string): Note => ({
  handleHash: hash(n),
  creator: `0x${"1".repeat(40)}`,
  openedAt,
  lastPaidAt: null,
  periodsPaid: 0,
  streamMinor: "5000000",
  paidTotalMinor: "0",
  earnedTotalMinor: "0",
  buyoutMinor: "300000000",
  capMultiple: 500,
  placementUrl: null,
  refusalHolder: `0x${"2".repeat(40)}`,
  state: "active",
  subname: null,
  openTxId: null,
});

function store(overrides: Partial<Store> = {}): Store & { inbound: unknown[] } {
  const inbound: unknown[] = [];
  return {
    inbound,
    notes: async () => [],
    note: async () => null,
    inventory: async () => [],
    ledger: async () => [],
    recordInboundRequest: async (b: unknown) => {
      inbound.push(b);
    },
    ...overrides,
  };
}

describe("asking to be backed", () => {
  it("is always refused", async () => {
    const reply = await handle(store(), "POST", "/notes/request", { handle: "hopeful" });
    assert.equal(reply.status, 403);
    assert.equal((reply.body as { error: string }).error, "DECLINE_INBOUND");
  });

  it("is refused even when the request looks like a strong candidate", async () => {
    // There is no shape of request that gets through. That is the point: the
    // eager seller is the worst asset in this business, and no amount of good
    // evidence changes which side of the table it arrived from.
    const reply = await handle(store(), "POST", "/notes/request", {
      followers: 50_000,
      postsLast90d: 180,
      activeWeeksLast26: 26,
    });
    assert.equal(reply.status, 403);
  });

  it("is logged, so we know how often it is asked", async () => {
    const s = store();
    await handle(s, "POST", "/notes/request", { who: "a" });
    await handle(s, "POST", "/notes/request", { who: "b" });
    assert.equal(s.inbound.length, 2);
  });

  it("does not promise a waiting list it does not have", async () => {
    const reply = await handle(store(), "POST", "/notes/request", {});
    assert.match((reply.body as { message: string }).message, /no waiting list/i);
  });
});

describe("the register", () => {
  it("lists notes most recent first, because the date is the product", async () => {
    const s = store({
      notes: async () => [note(1, "2026-01-01T00:00:00.000Z"), note(2, "2026-06-01T00:00:00.000Z")],
    });
    const reply = await handle(s, "GET", "/register", null);
    const body = reply.body as { notes: { handleHash: string }[] };
    assert.equal(body.notes[0]?.handleHash, hash(2));
  });

  it("publishes no field that could carry an identity", async () => {
    const s = store({ notes: async () => [note(1, "2026-01-01T00:00:00.000Z")] });
    const reply = await handle(s, "GET", "/register", null);
    const serialised = JSON.stringify(reply.body);
    for (const bad of ['"handle"', "username", "followers", "creator"]) {
      assert.ok(!serialised.includes(bad), `the register leaks ${bad}`);
    }
  });

  it("gives a note its subname even before one is written", async () => {
    const s = store({ note: async () => note(1, "2026-01-01T00:00:00.000Z") });
    const reply = await handle(s, "GET", `/register/${hash(1)}`, null);
    assert.match((reply.body as { subname: string }).subname, /\.notes\.scout\.eth$/);
  });

  it("404s a note that does not exist, rather than inventing one", async () => {
    const reply = await handle(store(), "GET", `/register/${hash(9)}`, null);
    assert.equal(reply.status, 404);
  });
});

describe("the ledger", () => {
  it("reports the running net from the most recent row", async () => {
    const rows: LedgerRow[] = [
      {
        kind: "revenue",
        category: "placement_sale",
        amountMinor: "60000000",
        handleHash: null,
        txId: null,
        note: "",
        at: "a",
        balanceMinor: "60000000",
      },
      {
        kind: "cost",
        category: "creator_payout",
        amountMinor: "20000000",
        handleHash: null,
        txId: null,
        note: "",
        at: "b",
        balanceMinor: "40000000",
      },
    ];
    const reply = await handle(store({ ledger: async () => rows }), "GET", "/ledger", null);
    const body = reply.body as { net: string; netFormatted: string };
    assert.equal(body.net, "40000000");
    assert.equal(body.netFormatted, "40.00 USDC");
  });

  it("reads zero rather than throwing on an empty book", async () => {
    const reply = await handle(store(), "GET", "/ledger", null);
    assert.equal((reply.body as { net: string }).net, "0");
  });
});
