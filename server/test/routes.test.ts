import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { toMinor, type Assessment, type Brief, type LedgerRow, type Negotiation, type SlateRow } from "@scout/shared";
import { FEE_BPS, handle, type IndexRow, type RosterRecord, type Store } from "../src/routes.js";

const HASH = `0x${"11".repeat(32)}` as const;
const OTHER = `0x${"22".repeat(32)}` as const;
const KEY = `0x${"33".repeat(32)}` as const;
const KEY2 = `0x${"44".repeat(32)}` as const;

const brief: Brief = {
  id: "tinybase-dec",
  business: "Tinybase",
  businessAddress: `0x${"ab".repeat(20)}`,
  product: "A hosted Postgres branch per pull request.",
  audience: "Backend engineers on small teams.",
  conversionDef: "a free-trial signup",
  valuePerConversionMinor: toMinor("8").toString(),
  targetMarginBps: 6_000,
  budgetMinor: toMinor("1600").toString(),
  deadline: "2026-12-20",
  excludeHandles: [],
  createdAt: "2026-12-05T00:00:00.000Z",
};

const slateRow: SlateRow = {
  handleHash: HASH,
  priceMinor: toMinor("68").toString(),
  ceilingMinor: toMinor("73.60").toString(),
  projectedConversions: 23,
  costPerConversionMinor: "0",
  convRateEst: { low: 0.08, mid: 0.11, high: 0.15 },
  confidence: "medium",
  rationale: "Replies are about Postgres costs.",
  overlapsWith: [],
  dealKey: KEY,
};

const assessment: Assessment = {
  briefId: brief.id,
  handleHash: OTHER,
  fitScore: 12,
  reachRate: 0.004,
  relevantAudience: 960.4,
  convRateEst: { low: 0, mid: 0.01, high: 0.03 },
  confidence: "high",
  ceilingMinor: "0",
  openAtMinor: "0",
  rationale: "Two hundred thousand followers of celebrity gossip. Not this brief's audience.",
  verdict: "decline",
  reason: "DECLINE_WRONG_AUDIENCE",
  decidedAt: "2026-12-05T01:00:00.000Z",
  model: "claude-opus-5-5",
  rubricHash: `0x${"ef".repeat(32)}`,
  costUsd: "0.020000",
};

const negotiation: Negotiation = {
  briefId: brief.id,
  handleHash: HASH,
  openedAtMinor: toMinor("40").toString(),
  askedMinor: toMinor("95").toString(),
  settledMinor: toMinor("68").toString(),
  turns: 4,
  elapsedSeconds: 900,
  outcome: "agreed",
  transcriptHash: `0x${"cd".repeat(32)}`,
  concessionPath: [toMinor("40").toString(), toMinor("56").toString(), toMinor("68").toString()],
  closedAt: "2026-12-05T02:00:00.000Z",
};

const ledger: LedgerRow[] = [
  {
    kind: "cost",
    category: "inference",
    amountMinor: toMinor("16").toString(),
    briefId: brief.id,
    handleHash: null,
    txId: null,
    note: "pool sweep",
    at: "2026-12-05T00:10:00.000Z",
    balanceMinor: "-16000000",
  },
  {
    kind: "revenue",
    category: "commission",
    amountMinor: toMinor("10.20").toString(),
    briefId: brief.id,
    handleHash: HASH,
    txId: "0.0.1234@1765000000.000000000",
    note: "deal settled",
    at: "2026-12-05T03:00:00.000Z",
    balanceMinor: "-5800000",
  },
];

const roster: RosterRecord = {
  handleHash: HASH,
  reachRate: 0.05,
  relevantAudience: 210,
  engagementAuth: "looks human",
  priceBand: "50-80",
  deliveries: 3,
  medianResponseHours: 6,
  termsHash: `0x${"aa".repeat(32)}`,
};

const index: IndexRow[] = [
  { niche: "devtools", samples: 9, band: "50-80", agreeRate: 0.4, overCeilingRate: 0.2 },
  { niche: "knitting", samples: 1, band: null, agreeRate: 1, overCeilingRate: 0 },
];

function store(over: Partial<Store> = {}): Store {
  return {
    brief: async (id) => (id === brief.id ? brief : null),
    createBrief: async (input) => ({ ...brief, ...(input as object) }),
    assessments: async () => [assessment],
    slate: async () => [slateRow],
    negotiations: async () => [negotiation],
    decide: async (_id, approve, reject) => ({ approved: approve, rejected: reject, unknown: [] }),
    verify: async () => ({ deliverableHash: `0x${"99".repeat(32)}`, txId: "0.0.1@1.0" }),
    roster: async () => roster,
    index: async () => index,
    ledger: async () => ledger,
    ...over,
  };
}

const briefBody = {
  business: "Tinybase",
  businessAddress: brief.businessAddress,
  product: brief.product,
  audience: brief.audience,
  conversionDef: brief.conversionDef,
  valuePerConversionMinor: brief.valuePerConversionMinor,
  targetMarginBps: 6_000,
  budgetMinor: brief.budgetMinor,
  deadline: brief.deadline,
  excludeHandles: [],
};

describe("submitting a brief", () => {
  it("echoes back the two numbers the ceiling is computed from", async () => {
    const reply = await handle(store(), "POST", "/briefs", briefBody);
    assert.equal(reply.status, 201);
    const body = reply.body as Record<string, unknown>;
    assert.equal(body.valuePerConversionMinor, brief.valuePerConversionMinor);
    assert.equal(body.targetMarginBps, 6_000);
    assert.equal(body.feeBps, FEE_BPS);
  });

  it("refuses a brief that does not say what a conversion is worth", async () => {
    const { valuePerConversionMinor, ...without } = briefBody;
    const reply = await handle(store(), "POST", "/briefs", without);
    assert.equal(reply.status, 400);
  });

  it("refuses a hundred-percent margin, which leaves no ceiling under it", async () => {
    const reply = await handle(store(), "POST", "/briefs", { ...briefBody, targetMarginBps: 10_000 });
    assert.equal(reply.status, 400);
  });
});

describe("the slate", () => {
  it("states the blended cost per conversion, which is the point of the screen", async () => {
    const reply = await handle(store(), "GET", "/briefs/tinybase-dec/slate", null);
    const body = reply.body as Record<string, any>;
    assert.equal(body.totalMinor, toMinor("68").toString());
    assert.equal(body.projectedConversions, 23);
    assert.equal(body.blendedCostPerConversion, "2.95 USDC");
    assert.equal(body.commissionMinor, toMinor("10.20").toString());
  });

  it("computes the cost per conversion rather than trusting the store's copy", async () => {
    // The stored field is deliberately wrong here. The number on the screen has
    // to be the quotient of the two numbers beside it.
    const reply = await handle(store(), "GET", "/briefs/tinybase-dec/slate", null);
    const row = (reply.body as any).rows[0];
    assert.equal(row.costPerConversion, "2.95 USDC");
    assert.notEqual(row.costPerConversionMinor, "0");
  });

  it("says nothing rather than dividing by zero", async () => {
    const zero = { ...slateRow, projectedConversions: 0 };
    const reply = await handle(store({ slate: async () => [zero] }), "GET", "/briefs/tinybase-dec/slate", null);
    assert.equal((reply.body as any).rows[0].costPerConversion, null);
  });

  it("flags going over budget instead of quietly dropping rows", async () => {
    const dear = { ...slateRow, priceMinor: toMinor("2000").toString() };
    const reply = await handle(store({ slate: async () => [dear] }), "GET", "/briefs/tinybase-dec/slate", null);
    assert.equal((reply.body as any).overBudget, true);
    assert.equal((reply.body as any).rows.length, 1);
  });

  it("carries no handle, no name and no URL", async () => {
    const reply = await handle(store(), "GET", "/briefs/tinybase-dec/slate", null);
    const row = (reply.body as any).rows[0];
    for (const key of Object.keys(row)) {
      assert.ok(!/^handle$|username|profile|url/i.test(key), `slate row carries ${key}`);
    }
    assert.equal(row.handleHash, HASH);
  });

  it("404s a brief nobody submitted", async () => {
    const reply = await handle(store(), "GET", "/briefs/nope/slate", null);
    assert.equal(reply.status, 404);
  });
});

describe("approval", () => {
  it("takes the keys the business named, and only those", async () => {
    const reply = await handle(store(), "POST", "/briefs/tinybase-dec/approve", {
      approve: [KEY],
      reject: [KEY2],
    });
    assert.equal(reply.status, 200);
    assert.deepEqual((reply.body as any).approved, [KEY]);
    assert.deepEqual((reply.body as any).rejected, [KEY2]);
  });

  it("treats an empty decision as a mistake, not as approving everything", async () => {
    const reply = await handle(store(), "POST", "/briefs/tinybase-dec/approve", {
      approve: [],
      reject: [],
    });
    assert.equal(reply.status, 400);
    assert.match((reply.body as any).message, /not an approval of everything/);
  });

  it("refuses a deal named in both lists", async () => {
    const reply = await handle(store(), "POST", "/briefs/tinybase-dec/approve", {
      approve: [KEY],
      reject: [KEY],
    });
    assert.equal(reply.status, 400);
  });

  it("refuses something that is not a deal key", async () => {
    const reply = await handle(store(), "POST", "/briefs/tinybase-dec/approve", {
      approve: ["all of them"],
    });
    assert.equal(reply.status, 400);
  });

  it("reports keys it did not recognise rather than silently ignoring them", async () => {
    const s = store({
      decide: async () => ({ approved: [KEY], rejected: [], unknown: [KEY2] }),
    });
    const reply = await handle(s, "POST", "/briefs/tinybase-dec/approve", { approve: [KEY, KEY2] });
    assert.deepEqual((reply.body as any).unknown, [KEY2]);
  });
});

describe("negotiations and assessments", () => {
  it("never publishes the concession path", async () => {
    const reply = await handle(store(), "GET", "/briefs/tinybase-dec/negotiations", null);
    const row = (reply.body as any).rows[0];
    assert.equal(row.concessionPath, undefined);
    assert.equal(row.transcriptHash, negotiation.transcriptHash);
  });

  it("counts the outcomes, so a negotiator that never loses is visible", async () => {
    const walked: Negotiation = { ...negotiation, handleHash: OTHER, settledMinor: null, outcome: "over_ceiling" };
    const s = store({ negotiations: async () => [negotiation, walked] });
    const reply = await handle(s, "GET", "/briefs/tinybase-dec/negotiations", null);
    assert.deepEqual((reply.body as any).byOutcome, { agreed: 1, over_ceiling: 1 });
  });

  it("publishes declines alongside the picks", async () => {
    const reply = await handle(store(), "GET", "/briefs/tinybase-dec/assessments", null);
    assert.deepEqual((reply.body as any).byReason, { DECLINE_WRONG_AUDIENCE: 1 });
    assert.equal((reply.body as any).rows[0].rationale, assessment.rationale);
  });
});

describe("verification", () => {
  it("hashes the post and returns the transaction", async () => {
    const reply = await handle(store(), "POST", `/deals/${KEY}/verify`, {
      url: "https://x.test/someone/status/1",
    });
    assert.equal(reply.status, 200);
    assert.match((reply.body as any).deliverableHash, /^0x[0-9a-f]{64}$/);
  });

  it("refuses anything that is not an https URL", async () => {
    for (const url of ["", "ftp://x", "http://x.test/p", 42, null]) {
      const reply = await handle(store(), "POST", `/deals/${KEY}/verify`, { url });
      assert.equal(reply.status, 400, `accepted ${String(url)}`);
    }
  });

  it("404s a deal that does not exist", async () => {
    const reply = await handle(store({ verify: async () => null }), "POST", `/deals/${KEY}/verify`, {
      url: "https://x.test/p/1",
    });
    assert.equal(reply.status, 404);
  });
});

describe("the roster", () => {
  it("resolves to the creator's ENS name and publishes a band", async () => {
    const reply = await handle(store(), "GET", `/roster/${HASH}`, null);
    const body = reply.body as any;
    assert.equal(body.name, `${"11".repeat(7)}.roster.scoutbar.eth`);
    assert.equal(body.priceBand, "50-80");
    assert.equal(body.settledMinor, undefined);
  });

  it("404s a creator nobody has assessed", async () => {
    const reply = await handle(store({ roster: async () => null }), "GET", `/roster/${HASH}`, null);
    assert.equal(reply.status, 404);
  });
});

describe("the index", () => {
  it("publishes only the niches with enough deals to hide an individual in", async () => {
    const reply = await handle(store(), "GET", "/index", null);
    const body = reply.body as any;
    assert.deepEqual(body.rows.map((r: IndexRow) => r.niche), ["devtools"]);
    assert.equal(body.withheldForTooFewSamples, 1);
  });
});

describe("the ledger", () => {
  it("shows the net and the most recent line first", async () => {
    const reply = await handle(store(), "GET", "/ledger", null);
    const body = reply.body as any;
    assert.equal(body.net, "-5800000");
    assert.equal(body.netFormatted, "-5.80 USDC");
    assert.equal(body.rows[0].category, "commission");
  });

  it("nets to zero with no rows rather than throwing", async () => {
    const reply = await handle(store({ ledger: async () => [] }), "GET", "/ledger", null);
    assert.equal((reply.body as any).net, "0");
  });
});

describe("unknown routes", () => {
  it("404 rather than falling through to something", async () => {
    for (const [method, path] of [
      ["GET", "/"],
      ["GET", "/notes/request"],
      ["POST", "/deals/approve-everything"],
      ["DELETE", "/ledger"],
    ] as const) {
      assert.equal((await handle(store(), method, path, null)).status, 404, `${method} ${path}`);
    }
  });
});
