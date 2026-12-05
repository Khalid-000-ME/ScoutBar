import { z } from "zod";
import { BACK_CODES, DECLINE_CODES, REASON_CODES } from "./reason-codes.js";
import { LEDGER_COST, LEDGER_REVENUE, SURFACES } from "./types.js";

/**
 * Wire schemas. Everything that crosses a boundary - the model's answer, an HCS
 * record, an API request - is parsed here rather than cast.
 */

const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, "expected a 32-byte hex hash");
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/, "expected a 20-byte hex address");
const minorUnits = z.string().regex(/^\d+$/, "expected an integer string in minor units");
const score = z.number().int().min(0).max(100);

/**
 * What the deep pass is allowed to return.
 *
 * `rationale` is required and capped because it becomes the body of the offer
 * message when the verdict is `back`, and the public record of the judgment when
 * it is `decline`. A decision with no stated reason is indistinguishable from a
 * broken screener.
 *
 * `offer_stream_minor` is present on both verdicts and must be "0" on a decline.
 * Making the field conditional would let a thin case arrive as a small offer,
 * which is precisely the failure the rubric is written to prevent: a weak case
 * is a decline, not a discount.
 */
export const decisionSchema = z
  .object({
    verdict: z.enum(["back", "decline"]),
    reason: z.enum(REASON_CODES),
    persistence: score,
    ceiling: score,
    rationale: z.string().min(1).max(400),
    offer_stream_minor: minorUnits,
    confidence: z.enum(["high", "medium", "low"]),
  })
  .refine((d) => (d.verdict === "back" ? (BACK_CODES as readonly string[]).includes(d.reason) : true), {
    message: "a `back` verdict must carry a BACK_* reason code",
    path: ["reason"],
  })
  .refine((d) => (d.verdict === "decline" ? (DECLINE_CODES as readonly string[]).includes(d.reason) : true), {
    message: "a `decline` verdict must carry a DECLINE_* reason code",
    path: ["reason"],
  })
  .refine((d) => d.verdict === "back" || d.offer_stream_minor === "0", {
    message: "a decline cannot carry an offer; a thin case is a decline, not a smaller number",
    path: ["offer_stream_minor"],
  })
  .refine((d) => d.verdict === "decline" || d.offer_stream_minor !== "0", {
    message: "a backing must carry a non-zero stream",
    path: ["offer_stream_minor"],
  });

export type DecisionOutput = z.infer<typeof decisionSchema>;

/** The cheap pass returns scores and one line. It never decides anything. */
export const pass1Schema = z.object({
  persistence: score,
  ceiling: score,
  reason: z.string().min(1).max(160),
});

export type Pass1Output = z.infer<typeof pass1Schema>;

/**
 * A decision as published to the public topic.
 *
 * There is no `handle` field, and there is no `followers` field. Both are
 * deliberate omissions rather than oversights: this record is permanent and
 * public, and neither a name nor an audience size attached to a judgment about
 * somebody's future belongs in something that cannot be deleted. The hash
 * answers the only question a reader needs - whether two records are about the
 * same candidate - and the backtest is scored on hashes throughout.
 */
export const hcsDecisionSchema = z.object({
  v: z.literal(1),
  kind: z.literal("decision"),
  handleHash: hex32,
  surface: z.enum(SURFACES),
  verdict: z.enum(["back", "decline"]),
  reason: z.enum(REASON_CODES),
  persistence: score,
  ceiling: score,
  rationale: z.string().max(400),
  confidence: z.enum(["high", "medium", "low"]),
  offerStreamMinor: minorUnits,
  model: z.string(),
  rubricHash: hex32,
  costUsd: z.string(),
  ts: z.string(),
});

export type HcsDecision = z.infer<typeof hcsDecisionSchema>;

/** The register: what happened to a note, and when. The date is the product. */
export const hcsRegisterSchema = z.object({
  v: z.literal(1),
  kind: z.literal("register"),
  event: z.enum(["opened", "paid", "lapsed", "assigned", "boughtout", "capped"]),
  handleHash: hex32,
  streamMinor: minorUnits.optional(),
  periodsPaid: z.number().int().min(0).optional(),
  to: address.optional(),
  txId: z.string().nullable(),
  ts: z.string(),
});

export type HcsRegister = z.infer<typeof hcsRegisterSchema>;

/**
 * An activity attestation.
 *
 * The contract will not pay a period without one of these, which is what makes
 * the stop-loss mechanical. An agent that could pay an inactive creator anyway
 * would be free to flatter its own portfolio.
 */
export const hcsAttestSchema = z.object({
  v: z.literal(1),
  kind: z.literal("attest"),
  handleHash: hex32,
  period: z.number().int().min(0),
  activeWeeks: z.number().int().min(0),
  postsInWindow: z.number().int().min(0),
  active: z.boolean(),
  ts: z.string(),
});

export type HcsAttest = z.infer<typeof hcsAttestSchema>;

export const hcsLedgerSchema = z.discriminatedUnion("kind", [
  z.object({
    v: z.literal(1),
    kind: z.literal("revenue"),
    category: z.enum(LEDGER_REVENUE),
    amountMinor: minorUnits,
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
 * published record may carry a plaintext handle. A new topic schema added
 * without being added here is the exact way that guarantee quietly lapses, so
 * the test asserts on this list's length too.
 */
export const PUBLISHED_SCHEMAS = {
  decision: hcsDecisionSchema,
  register: hcsRegisterSchema,
  attest: hcsAttestSchema,
  ledger: hcsLedgerSchema,
} as const;
