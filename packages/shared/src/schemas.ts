import { z } from "zod";
import { DECLINE_CODES, PURSUE_CODES, REASON_CODES } from "./reason-codes.js";
import { LEDGER_COST, LEDGER_REVENUE, NEGOTIATION_OUTCOMES, SURFACES } from "./types.js";

/**
 * Wire schemas. Everything that crosses a boundary - the model's answer, an HCS
 * record, an API request - is parsed here rather than cast.
 */

const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, "expected a 32-byte hex hash");
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/, "expected a 20-byte hex address");
const minorUnits = z.string().regex(/^\d+$/, "expected an integer string in minor units");
const score = z.number().int().min(0).max(100);
const rate = z.number().min(0).max(1);
const bps = z.number().int().min(0).max(10_000);

/** low <= mid <= high, and all three are shown to the business. */
export const convRateSchema = z
  .object({ low: rate, mid: rate, high: rate })
  .refine((c) => c.low <= c.mid && c.mid <= c.high, {
    message: "conversion estimate must satisfy low <= mid <= high",
  });

/**
 * What the assessment pass is allowed to return.
 *
 * `rationale` is required and capped because it is what the business reads on
 * the slate, and on a decline it is the public record of the judgement. An
 * assessment with no stated reason is indistinguishable from a broken screener.
 *
 * Note that the model returns a fit score and a conversion estimate but never a
 * price. The ceiling is arithmetic over those numbers, computed in code, so a
 * persuasive creator message cannot move it and a confused model cannot invent
 * it. The model is asked to judge an audience, which is the one thing here it is
 * actually better at than a formula.
 */
export const assessmentSchema = z
  .object({
    verdict: z.enum(["pursue", "decline"]),
    reason: z.enum(REASON_CODES),
    fit_score: score,
    conv_rate_est: convRateSchema,
    confidence: z.enum(["high", "medium", "low"]),
    rationale: z.string().min(1).max(400),
  })
  .refine(
    (d) => (d.verdict === "pursue" ? (PURSUE_CODES as readonly string[]).includes(d.reason) : true),
    { message: "a `pursue` verdict must carry a PURSUE_* reason code", path: ["reason"] },
  )
  .refine(
    (d) => (d.verdict === "decline" ? (DECLINE_CODES as readonly string[]).includes(d.reason) : true),
    { message: "a `decline` verdict must carry a DECLINE_* reason code", path: ["reason"] },
  )
  .refine((d) => d.verdict === "decline" || d.fit_score > 0, {
    message: "a pursue cannot rest on a zero fit score",
    path: ["fit_score"],
  })
  .refine((d) => d.confidence !== "high" || d.conv_rate_est.high - d.conv_rate_est.low <= 0.15, {
    message: "high confidence requires a range no wider than 15 points",
    path: ["confidence"],
  });

export type AssessmentOutput = z.infer<typeof assessmentSchema>;

/** The cheap wide pass returns one score and one line. It never decides anything. */
export const fitSchema = z.object({
  fit: score,
  reason: z.string().min(1).max(160),
});

export type FitOutput = z.infer<typeof fitSchema>;

/** What a business may submit. Parsed, not trusted. */
export const briefSchema = z.object({
  business: z.string().min(1).max(120),
  businessAddress: address,
  product: z.string().min(1).max(600),
  audience: z.string().min(1).max(400),
  conversionDef: z.string().min(1).max(160),
  valuePerConversionMinor: minorUnits,
  targetMarginBps: z.number().int().min(0).max(9_999),
  budgetMinor: minorUnits,
  deadline: z.string().min(1),
  excludeHandles: z.array(z.string().min(1).max(64)).max(500).default([]),
});

export type BriefInput = z.infer<typeof briefSchema>;

/** What the business sends back. A list of deal keys, and nothing else. */
export const approvalSchema = z.object({
  approve: z.array(hex32).max(200).default([]),
  reject: z.array(hex32).max(200).default([]),
});

/* ------------------------------------------------------------ HCS records */

/**
 * An assessment as published to the public topic.
 *
 * There is no `handle` field and no `followers` field. Both are deliberate
 * omissions rather than oversights: this record is permanent and public, and
 * neither a name nor an audience size attached to a judgement about somebody's
 * commercial worth belongs in something that cannot be deleted. The hash answers
 * the only question a reader needs - whether two records are about the same
 * candidate.
 *
 * The timestamp is the load-bearing field. It is what proves the conversion
 * projection was written before the campaign ran rather than after it.
 */
export const hcsAssessSchema = z.object({
  v: z.literal(1),
  kind: z.literal("assess"),
  briefId: z.string().max(64),
  handleHash: hex32,
  surface: z.enum(SURFACES),
  verdict: z.enum(["pursue", "decline"]),
  reason: z.enum(REASON_CODES),
  fitScore: score,
  reachRate: z.number().min(0),
  relevantAudience: z.number().min(0),
  convRateEst: convRateSchema,
  confidence: z.enum(["high", "medium", "low"]),
  ceilingMinor: minorUnits,
  openAtMinor: minorUnits,
  rationale: z.string().max(400),
  model: z.string(),
  rubricHash: hex32,
  costUsd: z.string(),
  ts: z.string(),
});

export type HcsAssess = z.infer<typeof hcsAssessSchema>;

/**
 * A closed negotiation.
 *
 * `transcriptHash` and not the transcript. What was said to a creator in a
 * private conversation is not ours to publish, and a hash is enough to prove
 * later that the record was not rewritten.
 *
 * `settledMinor` is here even though §10 keeps individual floors private, and
 * that is not a contradiction: an agreed price becomes `priceMinor` on a public
 * contract the moment the deal is quoted, so withholding it from the topic would
 * conceal nothing. What stays private is the *concession path* - every figure
 * named along the way - because that is what reveals where a creator would have
 * stopped, and it is the floor book's raw material. It is kept locally and only
 * ever published as an aggregate band.
 */
export const hcsNegSchema = z.object({
  v: z.literal(1),
  kind: z.literal("neg"),
  briefId: z.string().max(64),
  handleHash: hex32,
  openedAtMinor: minorUnits,
  askedMinor: minorUnits,
  settledMinor: minorUnits.nullable(),
  turns: z.number().int().min(0),
  elapsedSeconds: z.number().int().min(0),
  outcome: z.enum(NEGOTIATION_OUTCOMES),
  transcriptHash: hex32,
  policyHash: hex32,
  ts: z.string(),
});

export type HcsNeg = z.infer<typeof hcsNegSchema>;

/** A deal's state changes, each with the Hedera transaction that caused it. */
export const hcsDealSchema = z.object({
  v: z.literal(1),
  kind: z.literal("deal"),
  event: z.enum([
    "quoted",
    "approved",
    "rejected",
    "escrowed",
    "delivered",
    "settled",
    "expired",
    "refunded",
  ]),
  dealKey: hex32,
  briefId: z.string().max(64),
  handleHash: hex32,
  priceMinor: minorUnits.optional(),
  ceilingMinor: minorUnits.optional(),
  feeBps: bps.optional(),
  deliverableHash: hex32.optional(),
  txId: z.string().nullable(),
  ts: z.string(),
});

export type HcsDeal = z.infer<typeof hcsDealSchema>;

export const hcsLedgerSchema = z.discriminatedUnion("kind", [
  z.object({
    v: z.literal(1),
    kind: z.literal("revenue"),
    category: z.enum(LEDGER_REVENUE),
    amountMinor: minorUnits,
    briefId: z.string().max(64).nullable(),
    handleHash: hex32.nullable(),
    txId: z.string().nullable(),
    note: z.string().max(160),
    balanceMinor: z.string(),
    ts: z.string(),
  }),
  z.object({
    v: z.literal(1),
    kind: z.literal("cost"),
    category: z.enum(LEDGER_COST),
    amountMinor: minorUnits,
    briefId: z.string().max(64).nullable(),
    handleHash: hex32.nullable(),
    txId: z.string().nullable(),
    note: z.string().max(160),
    balanceMinor: z.string(),
    ts: z.string(),
  }),
]);

export type HcsLedgerEntry = z.infer<typeof hcsLedgerSchema>;

/**
 * Every schema that can be published to a consensus topic.
 *
 * Collected here so the privacy test can assert over all of them at once: no
 * published record may carry a plaintext handle, a creator's name, a URL or an
 * exact settled price for an identifiable creator. A new topic schema added
 * without being added here is the exact way that guarantee quietly lapses, so
 * the test asserts on this list's length too.
 */
export const PUBLISHED_SCHEMAS = {
  assess: hcsAssessSchema,
  neg: hcsNegSchema,
  deal: hcsDealSchema,
  ledger: hcsLedgerSchema,
} as const;
