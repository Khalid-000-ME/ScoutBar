import { z } from "zod";
import { AGENT_REASON_CODES } from "./reason-codes.js";

/**
 * Wire schemas. Everything that crosses a boundary - the model's answer, an HCS
 * record, an API request, Telegram initData - is parsed here rather than cast.
 */

const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, "expected a 32-byte hex hash");
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/, "expected a 20-byte hex address");
const minorUnits = z.string().regex(/^\d+$/, "expected an integer string in minor units");

/**
 * What the model is allowed to return.
 *
 * `reason_text` is written to the sender, so it is capped and required: a
 * forfeit with no explanation is indistinguishable from a broken judge.
 */
export const verdictSchema = z.object({
  verdict: z.enum(["refund", "forfeit"]),
  reason_code: z.enum(AGENT_REASON_CODES),
  reason_text: z.string().min(1).max(240),
  confidence: z.number().min(0).max(1),
});

export type VerdictOutput = z.infer<typeof verdictSchema>;

/** The JSON Schema handed to the API as a structured-output format. */
export const verdictJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "reason_code", "reason_text", "confidence"],
  properties: {
    verdict: { enum: ["refund", "forfeit"] },
    reason_code: { enum: [...AGENT_REASON_CODES] },
    reason_text: { type: "string", maxLength: 240 },
    confidence: { type: "number", minimum: 0, maximum: 1 },
  },
} as const;

/** A verdict as published to the public HCS log. */
export const hcsVerdictSchema = z.object({
  v: z.literal(1),
  kind: z.literal("verdict"),
  id: z.string(),
  chain: z.string(),
  escrow: address,
  recipient: z.string(),
  bodyHash: hex32,
  amount: minorUnits,
  asset: z.string(),
  verdict: z.enum(["refund", "forfeit"]),
  reasonCode: z.string(),
  reasonText: z.string().max(240),
  confidence: z.number().min(0).max(1),
  judge: z.string(),
  model: z.string(),
  costUsd: z.string(),
  /** Bloxchain proposal that authorised this settlement, when there was one. */
  govRef: z.string().nullable(),
  ts: z.string(),
});

export type HcsVerdict = z.infer<typeof hcsVerdictSchema>;

export const LEDGER_REVENUE = ["forfeit", "appeal_fee"] as const;
export const LEDGER_COST = ["inference", "audit", "hcs_submit", "gas", "ens_write"] as const;

export const hcsLedgerSchema = z.discriminatedUnion("kind", [
  z.object({
    v: z.literal(1),
    kind: z.literal("revenue"),
    ref: z.string(),
    amount: minorUnits,
    asset: z.string(),
    category: z.enum(LEDGER_REVENUE),
    balanceAfter: minorUnits,
    ts: z.string(),
    tx: z.string().nullable(),
  }),
  z.object({
    v: z.literal(1),
    kind: z.literal("cost"),
    ref: z.string(),
    amount: minorUnits,
    asset: z.string(),
    category: z.enum(LEDGER_COST),
    model: z.string().nullable(),
    inTok: z.number().int().nonnegative().nullable(),
    outTok: z.number().int().nonnegative().nullable(),
    cachedTok: z.number().int().nonnegative().nullable(),
    balanceAfter: minorUnits,
    ts: z.string(),
    tx: z.string().nullable(),
  }),
]);

export type HcsLedgerEntry = z.infer<typeof hcsLedgerSchema>;

/** Policy as resolved from ENS. Parsed, because a bad record must fail loudly. */
export const policySchema = z.object({
  name: z.string(),
  priceMinor: minorUnits,
  asset: z.string(),
  slaSeconds: z.number().int().positive(),
  topics: z.array(z.string()),
  escrow: z.string(),
  endpoint: z.string().url().nullable(),
  mcp: z.string().url().nullable(),
  verdictsTopic: z.string().nullable(),
  refundRate: z.number().min(0).max(1).nullable(),
  telegram: z.string().nullable(),
  chat: z.string().nullable(),
  rules: z.string().max(600).nullable(),
});

export type Policy = z.infer<typeof policySchema>;

/** POST /api/messages */
export const sendMessageSchema = z.object({
  recipient: z.string().min(3),
  subject: z.string().max(120).optional(),
  body: z.string().min(1).max(4000),
  senderLabel: z.string().max(120).optional(),
});

/** x402 payment proof handed back on the retry. */
export const paymentProofSchema = z.object({
  escrowId: z.string().regex(/^\d+$/),
  txHash: z.string().min(6),
  chainId: z.number().int(),
  payer: address,
});
