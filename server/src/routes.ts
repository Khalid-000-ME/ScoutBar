import {
  approvalSchema,
  briefSchema,
  commissionMinor,
  costPerConversionMinor,
  formatAmount,
  rosterSubname,
  type Assessment,
  type Brief,
  type LedgerRow,
  type Negotiation,
  type SlateRow,
} from "@scout/shared";

/**
 * The public surface.
 *
 * A pure function over a store, so every rule that matters is testable without
 * standing a server up. Three of those rules are worth naming here, because they
 * are the ones a careless refactor would quietly drop:
 *
 *  1. **Approval is the business's, and it is explicit.** There is no endpoint
 *     that commits a deal, and `POST /briefs/:id/approve` takes a list of deal
 *     keys the caller has to name. No "approve everything above a score", no
 *     threshold. The list is the human's decision, written down.
 *  2. **A slate row never carries a handle.** It is permanent, it is shared with
 *     a third party, and a creator's name attached to a published judgement
 *     about their audience is not ours to hand around.
 *  3. **The index publishes bands, never an individual floor.** The aggregate is
 *     the product; the individual figure would be a creator's negotiating
 *     position, taken from them by a tool they cooperated with.
 */

export interface IndexRow {
  niche: string;
  samples: number;
  band: string | null;
  agreeRate: number;
  overCeilingRate: number;
}

export interface RosterRecord {
  handleHash: string;
  reachRate: number;
  relevantAudience: number;
  engagementAuth: "looks human" | "unclear" | "suspect";
  /** A band. Never an exact settled figure. */
  priceBand: string | null;
  deliveries: number;
  medianResponseHours: number | null;
  termsHash: string;
}

export interface Store {
  brief(id: string): Promise<Brief | null>;
  createBrief(input: unknown): Promise<Brief>;
  /** Assessments for a brief, declines included. */
  assessments(briefId: string): Promise<Assessment[]>;
  slate(briefId: string): Promise<SlateRow[]>;
  negotiations(briefId: string): Promise<Negotiation[]>;
  /** Returns the keys actually moved, so a stale key in the request is visible. */
  decide(briefId: string, approve: string[], reject: string[]): Promise<{
    approved: string[];
    rejected: string[];
    unknown: string[];
  }>;
  /** Fetch the post, hash it, and mark the deal delivered. */
  verify(dealKey: string, url: string): Promise<{ deliverableHash: string; txId: string | null } | null>;
  roster(handleHash: string): Promise<RosterRecord | null>;
  index(): Promise<IndexRow[]>;
  ledger(): Promise<LedgerRow[]>;
}

export interface Reply {
  status: number;
  body: unknown;
}

const ok = (body: unknown): Reply => ({ status: 200, body });
const created = (body: unknown): Reply => ({ status: 201, body });
const notFound = (what: string): Reply => ({ status: 404, body: { error: `No such ${what}.` } });
const bad = (message: string, detail?: unknown): Reply => ({
  status: 400,
  body: { error: "INVALID", message, detail },
});

/** The published commission, so a caller can check the arithmetic themselves. */
export const FEE_BPS = 1500;

export async function handle(
  store: Store,
  method: string,
  path: string,
  body: unknown,
): Promise<Reply> {
  const segments = path.split("/").filter(Boolean);

  if (method === "POST" && path === "/briefs") {
    const parsed = briefSchema.safeParse(body);
    if (!parsed.success) {
      return bad("A brief has to say what a conversion is and what one is worth.", parsed.error.issues);
    }
    const brief = await store.createBrief(parsed.data);
    return created({
      id: brief.id,
      // The ceiling is arithmetic over these two, so they are echoed back: a
      // business that mistyped the value of a customer should see it before the
      // agent starts negotiating against the wrong number.
      valuePerConversionMinor: brief.valuePerConversionMinor,
      targetMarginBps: brief.targetMarginBps,
      feeBps: FEE_BPS,
      slate: `/briefs/${brief.id}/slate`,
    });
  }

  if (segments[0] === "briefs" && segments.length === 3) {
    const id = segments[1] as string;
    const brief = await store.brief(id);
    if (!brief) return notFound("brief");

    if (method === "GET" && segments[2] === "slate") {
      const rows = await store.slate(id);
      const total = rows.reduce((sum, r) => sum + BigInt(r.priceMinor), 0n);
      const projected = rows.reduce((sum, r) => sum + r.projectedConversions, 0);
      return ok({
        briefId: id,
        conversionDef: brief.conversionDef,
        budgetMinor: brief.budgetMinor,
        totalMinor: total.toString(),
        total: formatAmount(total),
        commissionMinor: commissionMinor(total, FEE_BPS).toString(),
        projectedConversions: projected,
        blendedCostPerConversion: (() => {
          const cpc = costPerConversionMinor(total, projected);
          return cpc === null ? null : formatAmount(cpc);
        })(),
        // Over budget is shown rather than silently truncated: which rows to drop
        // is the business's call, and a tool that chose for them would be making
        // the decision this product exists to hand back.
        overBudget: total > BigInt(brief.budgetMinor),
        rows: rows.map(publicSlateRow),
      });
    }

    if (method === "GET" && segments[2] === "negotiations") {
      const rows = await store.negotiations(id);
      return ok({
        briefId: id,
        count: rows.length,
        // Grouped by outcome, because the interesting number is how many walked
        // away: a negotiator that never loses is not negotiating.
        byOutcome: tally(rows.map((r) => r.outcome)),
        rows: rows.map(publicNegotiation),
      });
    }

    if (method === "GET" && segments[2] === "assessments") {
      const rows = await store.assessments(id);
      return ok({
        briefId: id,
        count: rows.length,
        // Declines included, and there are far more of them. A list of picks with
        // the declines hidden is a survivor list.
        byReason: tally(rows.map((r) => r.reason)),
        rows: rows.map(publicAssessment),
      });
    }

    if (method === "POST" && segments[2] === "approve") {
      const parsed = approvalSchema.safeParse(body);
      if (!parsed.success) {
        return bad("Name the deal keys to approve and to reject.", parsed.error.issues);
      }
      if (parsed.data.approve.length === 0 && parsed.data.reject.length === 0) {
        return bad("Nothing to decide. An empty approval is not an approval of everything.");
      }
      const overlap = parsed.data.approve.filter((k) => parsed.data.reject.includes(k));
      if (overlap.length > 0) {
        return bad("The same deal cannot be both approved and rejected.", overlap);
      }
      const result = await store.decide(id, parsed.data.approve, parsed.data.reject);
      return ok(result);
    }
  }

  if (method === "POST" && segments[0] === "deals" && segments[2] === "verify") {
    const url = (body as { url?: unknown } | null)?.url;
    if (typeof url !== "string" || !/^https:\/\/\S+$/.test(url)) {
      return bad("Give the https URL of the post.");
    }
    const result = await store.verify(segments[1] as string, url);
    if (!result) return notFound("deal");
    return ok(result);
  }

  if (method === "GET" && segments[0] === "roster" && segments.length === 2) {
    const record = await store.roster(segments[1] as string);
    if (!record) return notFound("creator");
    return ok({ ...record, name: rosterSubname(record.handleHash) });
  }

  if (method === "GET" && path === "/index") {
    const rows = await store.index();
    return ok({
      note: "Aggregate accepted-price bands. Individual creators' settled prices are never published.",
      rows: rows.filter((r) => r.band !== null),
      // Withheld rows are counted rather than dropped silently, so the index is
      // honest about how much it is not telling you yet.
      withheldForTooFewSamples: rows.filter((r) => r.band === null).length,
    });
  }

  if (method === "GET" && path === "/ledger") {
    const rows = await store.ledger();
    const net = rows.at(-1)?.balanceMinor ?? "0";
    return ok({ net, netFormatted: formatAmount(net), rows: rows.slice().reverse() });
  }

  return notFound("route");
}

/**
 * What a slate row looks like in public.
 *
 * No handle, and nothing that could be turned back into one. The cost per
 * conversion is computed here rather than trusted from the store, so the number
 * on the screen is always the quotient of the two numbers beside it.
 */
function publicSlateRow(row: SlateRow) {
  const cpc = costPerConversionMinor(BigInt(row.priceMinor), row.projectedConversions);
  return {
    handleHash: row.handleHash,
    dealKey: row.dealKey,
    priceMinor: row.priceMinor,
    price: formatAmount(row.priceMinor),
    ceilingMinor: row.ceilingMinor,
    projectedConversions: row.projectedConversions,
    costPerConversionMinor: cpc === null ? null : cpc.toString(),
    costPerConversion: cpc === null ? null : formatAmount(cpc),
    convRateEst: row.convRateEst,
    confidence: row.confidence,
    rationale: row.rationale,
    overlapsWith: row.overlapsWith,
  };
}

function publicAssessment(a: Assessment) {
  return {
    handleHash: a.handleHash,
    verdict: a.verdict,
    reason: a.reason,
    fitScore: a.fitScore,
    reachRate: a.reachRate,
    relevantAudience: Math.round(a.relevantAudience),
    convRateEst: a.convRateEst,
    confidence: a.confidence,
    ceilingMinor: a.ceilingMinor,
    rationale: a.rationale,
    decidedAt: a.decidedAt,
    model: a.model,
    rubricHash: a.rubricHash,
  };
}

/**
 * What a negotiation looks like in public.
 *
 * The concession path is absent. It is the sequence of figures named on the way
 * to a settlement, which is precisely what reveals where a particular creator
 * would have stopped - the one thing the floor book keeps to itself.
 */
function publicNegotiation(n: Negotiation) {
  return {
    handleHash: n.handleHash,
    openedAtMinor: n.openedAtMinor,
    askedMinor: n.askedMinor,
    settledMinor: n.settledMinor,
    turns: n.turns,
    elapsedSeconds: n.elapsedSeconds,
    outcome: n.outcome,
    transcriptHash: n.transcriptHash,
    closedAt: n.closedAt,
  };
}

function tally(values: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
  return counts;
}
