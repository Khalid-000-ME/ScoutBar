import type { Bot } from "grammy";
import { formatAmount } from "@pail/shared";
import type { Store } from "../store.js";
import type { BotConfig } from "../config.js";
import { MEMBER_PERMISSIONS } from "./join.js";

/**
 * Someone posts in a gated group.
 *
 * Three cases, and the ordering matters because the cheap check has to come
 * first - a cleared member posting is the common case and must cost nothing:
 *
 *   member            - leave it alone. They paid once; they are done.
 *   staked_pending    - hold the post: delete it, keep the text, enqueue the
 *                       judgment. It reappears attributed to them on a refund.
 *   restricted / new  - they should not have been able to post at all. Delete
 *                       defensively and re-point them at the Mini App.
 *
 * "Hold" rather than "reject" is deliberate. The group never sees an unjudged
 * first post, and a genuine sender's message is not lost - it goes up the moment
 * the refund lands, which is what makes the gate feel like onboarding instead of
 * censorship.
 */

export interface PostQueue {
  /** Hand a held first post to the judging pipeline. */
  enqueue(input: { chatId: number; tgUserId: number; text: string; messageId: number }): Promise<void>;
}

export function registerPostHandler(
  bot: Bot,
  store: Store,
  config: BotConfig,
  queue: PostQueue,
): void {
  bot.on("message", async (ctx, next) => {
    const chatId = ctx.chat?.id;
    const user = ctx.from;
    const messageId = ctx.message?.message_id;
    if (!chatId || !user || !messageId) return next();

    // Commands and DMs are handled elsewhere.
    if (ctx.chat?.type === "private") return next();
    const text = ctx.message?.text ?? ctx.message?.caption ?? "";
    if (text.startsWith("/")) return next();

    const group = await store.getGroup(chatId);
    if (!group) return next();
    if (user.id === group.ownerTgId || user.is_bot) return next();

    const membership = await store.getMembership(chatId, user.id);

    if (membership?.state === "member") return next();

    if (membership?.state === "staked_pending") {
      // They paid, they wrote, and the judgment has not come back. Hold it.
      const deleted = await ctx.api.deleteMessage(chatId, messageId).then(
        () => true,
        (error: unknown) => {
          console.error(`[post] could not delete ${messageId} in ${chatId}:`, error);
          return false;
        },
      );

      await store.upsertMembership({
        ...membership,
        firstPostMessageId: deleted ? messageId : null,
        firstPostText: text,
        updatedAt: new Date().toISOString(),
      });

      await queue.enqueue({ chatId, tgUserId: user.id, text, messageId });
      return;
    }

    // Restricted, or unknown to us. Either way they are not cleared to post.
    await ctx.api.deleteMessage(chatId, messageId).catch(() => {});

    const stake = formatAmount(BigInt(group.stakeMinor));
    const deepLink = `https://t.me/${config.botUsername}?start=${chatId}`;
    await ctx.api
      .sendMessage(
        user.id,
        `Your message in ${group.title} needs a ${stake} refundable deposit first. ${deepLink}`,
      )
      .catch(() => {});
  });
}

/** Restore permissions for a cleared member. Used by the pipeline on a refund. */
export async function admitMember(bot: Bot, chatId: number, tgUserId: number): Promise<void> {
  // No until_date: being cleared is permanent, which is the entire promise.
  await bot.api.restrictChatMember(chatId, tgUserId, MEMBER_PERMISSIONS);
}

/**
 * Put a held post back.
 *
 * The bot cannot post *as* the member, so it quotes them rather than pretending
 * to be them. Impersonating a user to "restore" their message would read as
 * broken the moment anyone looked at the avatar.
 */
export async function restorePost(
  bot: Bot,
  chatId: number,
  displayName: string,
  text: string,
): Promise<void> {
  await bot.api.sendMessage(chatId, `${displayName}:\n\n${text}`, {
    link_preview_options: { is_disabled: true },
  });
}
