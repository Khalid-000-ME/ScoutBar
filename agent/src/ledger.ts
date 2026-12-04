import { LEDGER_COST, fromMinor, type HcsLedgerEntry, type LedgerRow } from "@pail/shared";
import type { HcsWriter } from "./hcs.js";

/**
 * The agent's books.
 *
 * Revenue is forfeited deposits and appeal fees. Costs are the agent's own
 * inference, its consensus submissions, its gas and its ENS writes. Both sides
 * are published to HCS as they happen, so the ledger a judge reads is the same
 * ledger the agent kept, and every row carries the transaction that produced it.
 *
 * The running balance is maintained here rather than recomputed for display,
 * because a balance that only exists in a UI is not a balance.
 */

export type RevenueCategory = "forfeit" | "appeal_fee";
/**
 * Derived from the published schema, not restated, so the type the code uses and
 * the enum the HCS log validates against cannot drift apart.
 *
 * `audit` is inference the agent is never paid for: reading a cleared member's
 * later posts. It is a separate category precisely so it cannot hide inside
 * `inference` and flatter the margin.
 */
export type CostCategory = (typeof LEDGER_COST)[number];

export interface LedgerStore {
  append(row: LedgerRow): Promise<void>;
  balanceMinor(): Promise<bigint>;
  rows(limit?: number): Promise<LedgerRow[]>;
}

export interface RecordRevenue {
  ref: string;
  amountMinor: bigint;
  category: RevenueCategory;
  asset: string;
  chainId: number;
  txHash: string | null;
}

export interface RecordCost {
  ref: string;
  amountMinor: bigint;
  category: CostCategory;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  cachedTokens?: number | null;
  chainId?: number | null;
  txHash?: string | null;
}

export class Ledger {
  constructor(
    private readonly store: LedgerStore,
    private readonly hcs: HcsWriter | null,
  ) {}

  async recordRevenue(entry: RecordRevenue): Promise<LedgerRow> {
    const balanceAfter = (await this.store.balanceMinor()) + entry.amountMinor;
    const ts = new Date().toISOString();

    const published: HcsLedgerEntry = {
      v: 1,
      kind: "revenue",
      ref: entry.ref,
      amount: entry.amountMinor.toString(),
      asset: entry.asset,
      category: entry.category,
      balanceAfter: balanceAfter.toString(),
      ts,
      tx: entry.txHash,
    };

    const seq = await this.publish(published);

    const row: LedgerRow = {
      seq,
      kind: "revenue",
      ref: entry.ref,
      category: entry.category,
      amountMinor: entry.amountMinor.toString(),
      balanceAfterMinor: balanceAfter.toString(),
      asset: entry.asset,
      chainId: entry.chainId,
      txHash: entry.txHash,
      model: null,
      ts,
    };
    await this.store.append(row);
    return row;
  }

  async recordCost(entry: RecordCost): Promise<LedgerRow> {
    // Costs are signed negative in the running balance but stored as a positive
    // magnitude, so the published row reads the same way a bank statement does.
    const balanceAfter = (await this.store.balanceMinor()) - entry.amountMinor;
    const ts = new Date().toISOString();

    const published: HcsLedgerEntry = {
      v: 1,
      kind: "cost",
      ref: entry.ref,
      amount: entry.amountMinor.toString(),
      asset: "USD",
      category: entry.category,
      model: entry.model ?? null,
      inTok: entry.inputTokens ?? null,
      outTok: entry.outputTokens ?? null,
      cachedTok: entry.cachedTokens ?? null,
      balanceAfter: balanceAfter.toString(),
      ts,
      tx: entry.txHash ?? null,
    };

    const seq = await this.publish(published);

    const row: LedgerRow = {
      seq,
      kind: "cost",
      ref: entry.ref,
      category: entry.category,
      amountMinor: entry.amountMinor.toString(),
      balanceAfterMinor: balanceAfter.toString(),
      asset: "USD",
      chainId: entry.chainId ?? null,
      txHash: entry.txHash ?? null,
      model: entry.model ?? null,
      ts,
    };
    await this.store.append(row);
    return row;
  }

  /**
   * Publishing the ledger is best-effort, and deliberately so: a consensus
   * submission that fails must not lose the local row or abort a settlement
   * that already happened on-chain. The row is kept either way and the sequence
   * number is simply null, which is visible on the ledger page rather than
   * hidden.
   */
  private async publish(entry: HcsLedgerEntry): Promise<string | null> {
    if (!this.hcs) return null;
    try {
      const receipt = await this.hcs.submitLedgerEntry(entry);
      return receipt.sequenceNumber;
    } catch (error) {
      console.error("[ledger] HCS publish failed, row kept locally:", error);
      return null;
    }
  }

  async summary(): Promise<{ revenueMinor: string; costMinor: string; netMinor: string }> {
    const rows = await this.store.rows();
    let revenue = 0n;
    let cost = 0n;
    for (const row of rows) {
      if (row.kind === "revenue") revenue += BigInt(row.amountMinor);
      else cost += BigInt(row.amountMinor);
    }
    return {
      revenueMinor: revenue.toString(),
      costMinor: cost.toString(),
      netMinor: (revenue - cost).toString(),
    };
  }

  /** Human-readable net, for `/health` in the group. */
  async netUsd(): Promise<string> {
    const { netMinor } = await this.summary();
    return fromMinor(BigInt(netMinor));
  }
}
