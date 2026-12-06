import { readFileSync } from "node:fs";
import path from "node:path";
import { hcsAssessSchema, hcsDealSchema, hcsLedgerSchema } from "@scout/shared";
import { keccak256, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

/**
 * Publishing to Hedera Consensus Service.
 *
 * Three topics, created once by scripts/hcs-topics.mjs with no admin key and
 * the agent's key as the only submit key. Every record is validated against
 * the published schemas in @scout/shared before it is sent, so the privacy
 * test that guards those schemas also guards what reaches the topic: no
 * handle, no name, no URL - only a hash of the handle.
 *
 * Publishing never blocks the caller. A slow or failed submit costs a record,
 * not a deal.
 */

interface Topics {
  operator: string;
  topics: Record<"assess" | "deals" | "ledger", { topicId: string }>;
}

let topics: Topics | null | undefined;
function config(): Topics | null {
  if (topics !== undefined) return topics;
  try {
    topics = JSON.parse(readFileSync(path.join(process.cwd(), "..", "deployments", "296.hcs.json"), "utf8")) as Topics;
  } catch {
    topics = null;
  }
  return topics;
}

export function hcsTopics() {
  return config()?.topics ?? null;
}

/** The only identifier a published record carries for a creator. */
export const handleHash = (handle: string) => keccak256(toHex(handle.trim().toLowerCase())) as `0x${string}`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let clientPromise: Promise<any> | null = null;
async function client() {
  const cfg = config();
  if (!cfg || !process.env.AGENT_PK) return null;
  clientPromise ??= (async () => {
    const { Client, PrivateKey, AccountId } = await import("@hashgraph/sdk");
    const key = PrivateKey.fromStringECDSA(process.env.AGENT_PK!.replace(/^0x/, ""));
    // The operator must be the agent's account: check before trusting the file.
    const evm = privateKeyToAccount(process.env.AGENT_PK as `0x${string}`).address;
    const acct = (await fetch(`https://testnet.mirrornode.hedera.com/api/v1/accounts/${evm}`).then((r) => r.json())) as { account: string };
    return { c: Client.forTestnet().setOperator(AccountId.fromString(acct.account), key), key };
  })();
  return clientPromise;
}

async function submit(topic: keyof Topics["topics"], record: unknown): Promise<string | null> {
  const cfg = config();
  const cl = await client();
  if (!cfg || !cl) return null;
  const { TopicMessageSubmitTransaction } = await import("@hashgraph/sdk");
  const tx = await new TopicMessageSubmitTransaction().setTopicId(cfg.topics[topic].topicId).setMessage(JSON.stringify(record)).execute(cl.c);
  await tx.getReceipt(cl.c);
  return tx.transactionId.toString();
}

/** Fire and forget: never awaited by a deal or a run. */
function send(topic: keyof Topics["topics"], record: unknown) {
  void submit(topic, record).catch((e) => console.warn(`hcs ${topic}:`, e instanceof Error ? e.message : e));
}

export const SCOUT_RUBRIC_HASH = keccak256(toHex("scout-fit-v1: fit 0-100, conversion low<=mid<=high, never a price")) as `0x${string}`;

export function publishAssessment(a: {
  briefId: string;
  handle: string;
  fit: number;
  reachRate: number;
  relevantAudience: number;
  conv: { low: number; mid: number; high: number };
  ceilingMinor: bigint;
  openMinor: bigint;
  model: string;
}) {
  const pursue = a.fit >= 50 && a.ceilingMinor > 0n;
  const record = hcsAssessSchema.parse({
    v: 1,
    kind: "assess",
    briefId: a.briefId.slice(0, 64),
    handleHash: handleHash(a.handle),
    surface: "bluesky",
    verdict: pursue ? "pursue" : "decline",
    reason: pursue ? "PURSUE_STRONG_FIT" : a.fit < 50 ? "DECLINE_WRONG_AUDIENCE" : "DECLINE_LOW_INTENT",
    fitScore: a.fit,
    reachRate: a.reachRate,
    relevantAudience: a.relevantAudience,
    convRateEst: a.conv,
    confidence: "low",
    ceilingMinor: a.ceilingMinor.toString(),
    openAtMinor: a.openMinor.toString(),
    // The model's sentence can name the person; the public record keeps only the numbers.
    rationale: "",
    model: a.model,
    rubricHash: SCOUT_RUBRIC_HASH,
    costUsd: "0.000000",
    ts: new Date().toISOString(),
  });
  send("assess", record);
}

const EVENTS = { quote: "quoted", approve: "approved", escrow: "escrowed", deliver: "delivered", settle: "settled" } as const;

export function publishDealStep(d: {
  action: keyof typeof EVENTS;
  dealKey: `0x${string}`;
  briefId: string;
  handle: string;
  priceMinor?: string;
  ceilingMinor?: string;
  deliverableHash?: `0x${string}`;
  txHash: string;
}) {
  const record = hcsDealSchema.parse({
    v: 1,
    kind: "deal",
    event: EVENTS[d.action],
    dealKey: d.dealKey,
    briefId: d.briefId.slice(0, 64),
    handleHash: handleHash(d.handle),
    ...(d.priceMinor && d.priceMinor !== "0" ? { priceMinor: d.priceMinor } : {}),
    ...(d.ceilingMinor && d.ceilingMinor !== "0" ? { ceilingMinor: d.ceilingMinor } : {}),
    feeBps: 1500,
    ...(d.deliverableHash ? { deliverableHash: d.deliverableHash } : {}),
    txId: d.txHash,
    ts: new Date().toISOString(),
  });
  send("deals", record);

  if (d.action === "settle" && d.priceMinor) {
    const fee = ((BigInt(d.priceMinor) * 1500n) / 10_000n).toString();
    send(
      "ledger",
      hcsLedgerSchema.parse({
        v: 1,
        kind: "revenue",
        category: "commission",
        amountMinor: fee,
        briefId: d.briefId.slice(0, 64),
        handleHash: handleHash(d.handle),
        txId: d.txHash,
        note: "15% at settlement; balanceMinor is this entry, not a running total",
        balanceMinor: fee,
        ts: new Date().toISOString(),
      }),
    );
  }
}
