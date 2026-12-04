import type { Hex } from "viem";
import {
  fromMinor,
  shouldBan,
  truncate,
  txUrl,
  type GroupPolicy,
  type Message,
  type Verdict,
} from "@pail/shared";
import {
  judge,
  renderGroupPolicy,
  type JudgeOutcome,
  type Ledger,
  type HcsWriter,
  type SelfRegulator,
  type SettlementProposer,
  type SettlementRelayer,
} from "@pail/agent";
import { openBody, reasonHash } from "./crypto.js";
import type { Store } from "./store.js";

/**
 * One staked message, start to finish.
 *
 * The order of operations is the whole design, so it is worth stating:
 *
 *   1. judge        - the model reads what they wrote
 *   2. propose      - the governed Account is asked to authorise the outcome
 *   3. settle       - only if authorised, the escrow moves the money on Hedera
 *   4. publish      - the verdict goes to HCS, including refusals
 *   5. account      - revenue and the agent's own costs go to the ledger
 *   6. act          - the chat is updated: admitted, or deleted and told why
 *
 * Steps 2 and 3 are deliberately not merged. The agent produces a verdict; it
 * does not produce a settlement. If the governed Account holds the proposal and
 * the group owner cancels it, step 3 never runs, the SLA lapses, and the
 * sender's deposit returns by itself.
 *
 * Costs are recorded even when the outcome is a refusal or a failure. An agent
 * that only books the inference it got paid for is keeping a flattering ledger,
 * and the profitability claim is only worth anything if the losses are in it.
 */

export interface ChatActions {
  /** Grant full permissions. The member posts freely from here on. */
  admit(chatId: number, tgUserId: number): Promise<void>;
  /** Take those permissions back. Used when an audit withdraws a clearance. */
  revoke(chatId: number, tgUserId: number): Promise<void>;
  /** Put the held post back, attributed to its author. */
  restorePost(chatId: number, tgUserId: number, text: string): Promise<void>;
  /** Remove a member outright. Reserved for deception. */
  ban(chatId: number, tgUserId: number): Promise<void>;
  /** DM the sender the outcome and the reason, verbatim. */
  notify(tgUserId: number, text: string): Promise<void>;
}

export interface PipelineDeps {
  store: Store;
  ledger: Ledger;
  hcs: HcsWriter | null;
  proposer: SettlementProposer;
  relayer: SettlementRelayer;
  regulator: SelfRegulator;
  chat: ChatActions;
  encryptionKey: string;
  /** Name under which this judge publishes, e.g. "gate.demo.pail.eth". */
  judgeName: string;
  hbarUsdPrice: number;
}

export interface PipelineResult {
  verdict: Verdict | null;
  refused: boolean;
  settleTxHash: string | null;
  held: boolean;
}

export async function processStakedMessage(
  deps: PipelineDeps,
  input: { message: Message; group: GroupPolicy; tgUserId: number },
): Promise<PipelineResult> {
  const { message, group, tgUserId } = input;

  const body = openBody(message.bodyCiphertext, deps.encryptionKey);

  // 1. Judge.
  const outcome: JudgeOutcome = await judge({
    policyBlock: renderGroupPolicy(group),
    message: { subject: message.subject, body, senderLabel: message.senderLabel },
    strictMode: deps.regulator.strictMode,
  });

  await deps.ledger.recordCost({
    ref: message.id,
    amountMinor: outcome.costMinor,
    category: "inference",
    model: outcome.model,
    inputTokens: outcome.kind === "verdict" ? outcome.usage.inputTokens : null,
    outputTokens: outcome.kind === "verdict" ? outcome.usage.outputTokens : null,
    cachedTokens: outcome.kind === "verdict" ? outcome.usage.cachedInputTokens : null,
  });

  if (outcome.kind === "refusal") {
    // Published, not swallowed. Being able to show that the agent was asked and
    // declined, at a consensus timestamp, is the point of having a public log.
    await publishVerdict(deps, {
      message,
      verdict: "refund",
      reasonCode: "SLA_EXPIRED",
      reasonText: "This gate could not judge your message, so your deposit returns automatically.",
      confidence: 0,
      model: outcome.model,
      costMinor: outcome.costMinor,
      govRef: null,
      refused: true,
      refusalCategory: outcome.category,
    });

    await deps.chat.notify(
      tgUserId,
      "This gate could not judge your message. Your deposit returns automatically when the deadline passes - you do not need to do anything.",
    );

    return { verdict: null, refused: true, settleTxHash: null, held: false };
  }

  const verdict = outcome.verdict;
  const rHash = reasonHash({ reasonCode: outcome.reasonCode, reasonText: outcome.reasonText });

  // 2. Ask the governed Account to authorise it.
  const proposal = await deps.proposer.propose({
    escrowId: message.escrowId,
    verdict,
    amountMinor: BigInt(message.stakeAmount),
    reasonHash: rHash,
  });

  await deps.store.updateMessage(message.id, {
    verdict,
    reasonCode: outcome.reasonCode,
    reasonText: outcome.reasonText,
    confidence: outcome.confidence,
    judgedBy: deps.judgeName,
    judgedAt: new Date().toISOString(),
    inferenceCostUsd: fromMinor(outcome.costMinor),
    govTxId: proposal.txHash,
  });

  deps.regulator.record(verdict);

  // A forfeit above the review threshold waits for a human. The verdict stands,
  // the money does not move, and the post stays deleted meanwhile - which is the
  // honest state: the group is protected while the owner decides.
  if (proposal.route === "held") {
    await publishVerdict(deps, {
      message,
      verdict,
      reasonCode: outcome.reasonCode,
      reasonText: outcome.reasonText,
      confidence: outcome.confidence,
      model: outcome.model,
      costMinor: outcome.costMinor,
      govRef: proposal.settlementId,
      refused: false,
      refusalCategory: null,
    });

    await deps.chat.notify(
      tgUserId,
      [
        "Your deposit is held pending review.",
        "",
        outcome.reasonText,
        "",
        "A human moderator has to approve this one before anything happens to your money. If they decline, your deposit returns automatically.",
      ].join("\n"),
    );

    return { verdict, refused: false, settleTxHash: null, held: true };
  }

  // 3. Settle on Hedera, naming the authorisation that permitted it.
  const settlement = await deps.relayer.settle({
    escrowId: message.escrowId,
    refund: verdict === "refund",
    // The commitment to what was judged. This is the message's real body hash,
    // sealed in the queue before judging - the deposit itself committed to
    // nothing, because it was paid before this text existed.
    bodyHash: message.bodyHash as Hex,
    reasonHash: rHash,
    settlementId: proposal.settlementId,
  });

  await deps.store.updateMessage(message.id, { settleTxHash: settlement.txHash });

  // 4 and 5. Publish, then account for both sides.
  await publishVerdict(deps, {
    message,
    verdict,
    reasonCode: outcome.reasonCode,
    reasonText: outcome.reasonText,
    confidence: outcome.confidence,
    model: outcome.model,
    costMinor: outcome.costMinor,
    govRef: proposal.settlementId,
    refused: false,
    refusalCategory: null,
  });

  const gasMinor = await deps.relayer
    .gasCostMinor(settlement.gasUsed, deps.hbarUsdPrice)
    .catch(() => 0n);
  if (gasMinor > 0n) {
    await deps.ledger.recordCost({
      ref: message.id,
      amountMinor: gasMinor,
      category: "gas",
      chainId: message.chainId,
      txHash: settlement.txHash,
    });
  }

  if (verdict === "forfeit") {
    await deps.ledger.recordRevenue({
      ref: message.id,
      amountMinor: BigInt(message.stakeAmount),
      category: "forfeit",
      asset: "USDC",
      chainId: message.chainId,
      txHash: settlement.txHash,
    });
  }

  // 6. Update the chat.
  const explorer = txUrl(message.chainId, settlement.txHash);

  if (verdict === "refund") {
    await deps.chat.admit(group.chatId, tgUserId);
    if (message.subject === null && body.length > 0) {
      await deps.chat.restorePost(group.chatId, tgUserId, body);
    }
    await deps.store.upsertMembership({
      chatId: group.chatId,
      tgUserId,
      state: "member",
      escrowId: message.escrowId,
      messageId: message.id,
      firstPostMessageId: null,
      firstPostText: null,
      walletAddr: message.senderAddr,
      clearedAt: new Date().toISOString(),
      postsSinceCleared: 0,
      strikes: 0,
      updatedAt: new Date().toISOString(),
    });

    await deps.chat.notify(
      tgUserId,
      [
        `Refunded in full. ${fromMinor(BigInt(message.stakeAmount))} USDC is on its way back.`,
        "",
        outcome.reasonText,
        "",
        "You are a member of this group now and you post without waiting. Keep writing like that and it stays that way.",
        explorer,
      ].join("\n"),
    );
  } else {
    if (shouldBan(outcome.reasonCode)) await deps.chat.ban(group.chatId, tgUserId);

    await deps.store.upsertMembership({
      chatId: group.chatId,
      tgUserId,
      state: shouldBan(outcome.reasonCode) ? "banned" : "restricted",
      escrowId: message.escrowId,
      messageId: message.id,
      firstPostMessageId: null,
      firstPostText: null,
      walletAddr: message.senderAddr,
      clearedAt: null,
      postsSinceCleared: 0,
      strikes: 0,
      updatedAt: new Date().toISOString(),
    });

    await deps.chat.notify(
      tgUserId,
      [
        `Your deposit was forfeited to the group. ${fromMinor(BigInt(message.stakeAmount))} USDC.`,
        "",
        outcome.reasonText,
        "",
        "If you think that was wrong, reply /appeal and a second agent will review it.",
        explorer,
      ].join("\n"),
    );
  }

  // Publishing the refund rate is the last thing, and a failure here must not
  // undo a settlement that has already happened on-chain.
  try {
    await deps.regulator.publish();
  } catch (error) {
    console.error("[pipeline] refund-rate publish failed:", error);
  }

  return { verdict, refused: false, settleTxHash: settlement.txHash, held: false };
}

async function publishVerdict(
  deps: PipelineDeps,
  input: {
    message: Message;
    verdict: Verdict;
    reasonCode: string;
    reasonText: string;
    confidence: number;
    model: string;
    costMinor: bigint;
    govRef: Hex | null;
    refused: boolean;
    refusalCategory: string | null;
  },
): Promise<void> {
  if (!deps.hcs) return;

  try {
    const receipt = await deps.hcs.submitVerdict({
      v: 1,
      kind: "verdict",
      id: input.message.escrowId,
      chain: String(input.message.chainId),
      escrow: input.message.stakeAsset,
      // The sender is published as the label they staked under - a wallet or an
      // ENS name. Their Telegram id is never written here.
      recipient: input.message.recipientName,
      bodyHash: input.message.bodyHash,
      amount: input.message.stakeAmount,
      asset: "USDC",
      verdict: input.verdict,
      reasonCode: input.refused ? `REFUSED:${input.refusalCategory ?? "unknown"}` : input.reasonCode,
      reasonText: truncate(input.reasonText, 200, 0),
      confidence: input.confidence,
      judge: deps.judgeName,
      model: input.model,
      costUsd: fromMinor(input.costMinor),
      govRef: input.govRef,
      ts: new Date().toISOString(),
    });

    await deps.store.updateMessage(input.message.id, { hcsSeq: receipt.sequenceNumber });

    if (receipt.feeTinybar) {
      const feeMinor = BigInt(Math.round((Number(receipt.feeTinybar) / 1e8) * deps.hbarUsdPrice * 1e6));
      if (feeMinor > 0n) {
        await deps.ledger.recordCost({
          ref: input.message.id,
          amountMinor: feeMinor,
          category: "hcs_submit",
          txHash: receipt.transactionId,
        });
      }
    }
  } catch (error) {
    // The verdict log is the audit trail, not the source of truth for the
    // money. A consensus failure is recorded and surfaced, never allowed to
    // reverse a settlement.
    console.error("[pipeline] HCS verdict publish failed:", error);
  }
}
