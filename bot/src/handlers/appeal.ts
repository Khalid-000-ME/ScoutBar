import type { Bot } from "grammy";
import { formatAmount, REASONS, type Message } from "@pail/shared";
import type { Store } from "../store.js";
import type { BotConfig } from "../config.js";

/**
 * `/appeal`, in a DM.
 *
 * A gate that cannot be wrong in public is a gate nobody should trust, so the
 * appeal exists mainly as a standing admission that the judge is fallible. A
 * second agent re-reads the message under a stricter instruction, and an
 * overturn returns the stake *and* the appeal fee - being right never costs
 * anything.
 *
 * The fee is there only so appealing cannot be automated for free. It is
 * refunded on every successful appeal.
 */

export interface AppealDeps {
  store: Store;
  config: BotConfig;
  /** Pulls the appeal fee and moves the deposit to Appealed on-chain. */
  openAppeal(message: Message): Promise<{ txHash: string }>;
}

export function registerAppealHandler(bot: Bot, deps: AppealDeps): void {
  bot.command("appeal", async (ctx) => {
    if (ctx.chat?.type !== "private") {
      await ctx.reply("Send /appeal in a direct message to me, not in the group.");
      return;
    }

    const userId = ctx.from?.id;
    if (!userId) return;

    const forfeited = await findLatestForfeit(deps.store, userId);
    if (!forfeited) {
      await ctx.reply("I have no forfeited deposit on record for you.");
      return;
    }

    if (forfeited.message.appeal) {
      const outcome = forfeited.message.appeal.outcome;
      await ctx.reply(
        outcome === null
          ? "That appeal is already open. A second agent is reviewing it."
          : outcome === "overturned"
            ? "That appeal already succeeded, and your deposit and fee were returned."
            : "That appeal was already reviewed and the original verdict stood.",
      );
      return;
    }

    const reason = forfeited.message.reasonCode ? REASONS[forfeited.message.reasonCode] : null;

    try {
      const { txHash } = await deps.openAppeal(forfeited.message);
      await deps.store.updateMessage(forfeited.message.id, {
        appeal: {
          requestedAt: new Date().toISOString(),
          feeAmount: deps.config.forfeitReviewThresholdMinor.toString(),
          outcome: null,
          judgedBy: null,
          reasonText: null,
          resolvedAt: null,
        },
      });

      await ctx.reply(
        [
          "Appeal opened.",
          "",
          `The original verdict was ${reason?.label ?? forfeited.message.reasonCode}: ${forfeited.message.reasonText ?? ""}`,
          "",
          "A second agent will re-read what you wrote. If it disagrees, you get your deposit and the appeal fee back in full.",
          txHash,
        ].join("\n"),
        { link_preview_options: { is_disabled: true } },
      );
    } catch (error) {
      // The usual causes are a closed appeal window or a stake already swept to
      // the treasury. Both are worth saying plainly rather than as a stack trace.
      await ctx.reply(
        [
          "I could not open that appeal.",
          "",
          String(error instanceof Error ? error.message : error),
        ].join("\n"),
      );
    }
  });

  bot.command("status", async (ctx) => {
    if (ctx.chat?.type !== "private") return;
    const userId = ctx.from?.id;
    if (!userId) return;

    const latest = await findLatest(deps.store, userId);
    if (!latest) {
      await ctx.reply("I have nothing on record for you yet.");
      return;
    }

    const message = latest.message;
    const stake = formatAmount(BigInt(message.stakeAmount));

    if (!message.verdict) {
      await ctx.reply(
        [
          `${stake} staked, awaiting a verdict.`,
          `Deadline: ${message.slaDeadline}`,
          "",
          "If no verdict arrives by then, your deposit returns automatically.",
          `${deps.config.publicBaseUrl}/app/status/${message.id}`,
        ].join("\n"),
      );
      return;
    }

    await ctx.reply(
      [
        message.verdict === "refund" ? `Refunded: ${stake}.` : `Forfeited: ${stake}.`,
        "",
        message.reasonText ?? "",
        "",
        `${deps.config.publicBaseUrl}/app/status/${message.id}`,
      ].join("\n"),
      { link_preview_options: { is_disabled: true } },
    );
  });
}

/**
 * Find a user's most recent message by their Telegram id.
 *
 * The lookup goes through the sender label (`tg:<id>`) rather than a join on an
 * identity table, because the Telegram id deliberately never leaves local
 * storage. The label is the one place the two identities meet.
 */
async function findLatest(store: Store, tgUserId: number): Promise<{ message: Message } | null> {
  const groups = await store.listGroups();
  for (const group of groups) {
    const membership = await store.getMembership(group.chatId, tgUserId);
    if (!membership?.messageId) continue;
    const message = await store.getMessage(membership.messageId);
    if (message) return { message };
  }
  return null;
}

async function findLatestForfeit(store: Store, tgUserId: number): Promise<{ message: Message } | null> {
  const latest = await findLatest(store, tgUserId);
  if (!latest) return null;
  return latest.message.verdict === "forfeit" ? latest : null;
}
