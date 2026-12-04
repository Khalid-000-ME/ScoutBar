import type { Bot, Context } from "grammy";
import type { ChatPermissions } from "grammy/types";
import { formatAmount } from "@pail/shared";
import type { Store } from "../store.js";
import type { BotConfig } from "../config.js";

/**
 * A new member arrives.
 *
 * Everything that follows depends on three Bot API calls working, so they are
 * the first thing to prove on a real group rather than the last:
 * `restrictChatMember`, `deleteMessage`, and receiving `chat_member` updates at
 * all. The third is the one that catches people out - Telegram does **not**
 * deliver `chat_member` unless it is listed explicitly in `allowed_updates`
 * when the webhook is set. See `setWebhook` in server.ts.
 *
 * The flow: restrict to zero permissions, then DM a deep link into the Mini App
 * carrying this chat's id. The restriction is what makes the stake meaningful;
 * without it the "gate" is a suggestion.
 */

/** Every permission off. A restricted member can read and nothing else. */
export const NO_PERMISSIONS: ChatPermissions = {
  can_send_messages: false,
  can_send_audios: false,
  can_send_documents: false,
  can_send_photos: false,
  can_send_videos: false,
  can_send_video_notes: false,
  can_send_voice_notes: false,
  can_send_polls: false,
  can_send_other_messages: false,
  can_add_web_page_previews: false,
  can_change_info: false,
  can_invite_users: false,
  can_pin_messages: false,
  can_manage_topics: false,
};

/** What a cleared member gets. Ordinary posting rights, permanently. */
export const MEMBER_PERMISSIONS: ChatPermissions = {
  can_send_messages: true,
  can_send_audios: true,
  can_send_documents: true,
  can_send_photos: true,
  can_send_videos: true,
  can_send_video_notes: true,
  can_send_voice_notes: true,
  can_send_polls: true,
  can_send_other_messages: true,
  can_add_web_page_previews: true,
  can_change_info: false,
  can_invite_users: true,
  can_pin_messages: false,
  can_manage_topics: false,
};

export function registerJoinHandler(bot: Bot, store: Store, config: BotConfig): void {
  bot.on("chat_member", async (ctx) => {
    const update = ctx.chatMember;
    const chatId = update.chat.id;
    const user = update.new_chat_member.user;
    const status = update.new_chat_member.status;

    // Only act on an actual join. Telegram sends chat_member for every status
    // change, including the bot's own promotion and people leaving.
    const joined = status === "member" && update.old_chat_member.status !== "member";
    if (!joined || user.is_bot) return;

    const group = await store.getGroup(chatId);
    if (!group) return;

    const existing = await store.getMembership(chatId, user.id);

    // Cleared once, posting freely. This is the line that makes Pail an onboarding
    // cost rather than a toll, so a returning cleared member is never gated
    // again - not even after they leave and rejoin.
    if (existing?.state === "member" && group.firstMessageOnly) {
      await ctx.api.restrictChatMember(chatId, user.id, MEMBER_PERMISSIONS).catch(() => {});
      return;
    }

    if (existing?.state === "banned") return;

    try {
      await ctx.api.restrictChatMember(chatId, user.id, NO_PERMISSIONS);
    } catch (error) {
      // Almost always "the bot is not an admin" or "not enough rights". Failing
      // silently here would mean a group that looks gated and is not, so the
      // owner is told instead.
      console.error(`[join] could not restrict ${user.id} in ${chatId}:`, error);
      await notifyOwner(ctx, group.ownerTgId, chatId);
      return;
    }

    await store.upsertMembership({
      chatId,
      tgUserId: user.id,
      state: "restricted",
      escrowId: null,
      messageId: null,
      firstPostMessageId: null,
      firstPostText: null,
      walletAddr: existing?.walletAddr ?? null,
      clearedAt: null,
      postsSinceCleared: 0,
      strikes: 0,
      updatedAt: new Date().toISOString(),
    });

    const stake = formatAmount(BigInt(group.stakeMinor));
    const deepLink = `https://t.me/${config.botUsername}?start=${chatId}`;

    // The DM is the whole onboarding, so it says the price, the refund and the
    // "never again" in that order. A new member deciding whether to bother needs
    // the third sentence more than the first.
    const dm = [
      `You joined ${group.title}.`,
      "",
      `Your first message there needs a ${stake} deposit. An agent reads what you wrote and judges it afterwards.`,
      "",
      "Write something real and you get every cent back, and you post without waiting from then on. Shill or paste a template and it goes to the group.",
      "",
      group.rules ? `The group's rules, which the agent is held to as well:\n${group.rules}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await ctx.api.sendMessage(user.id, dm, {
        reply_markup: {
          inline_keyboard: [[{ text: `Stake ${stake} and post`, url: deepLink }]],
        },
      });
    } catch {
      // A user who has never talked to the bot cannot be DMed. Say it in the
      // group once, mentioning them, rather than leaving them muted and
      // confused with no idea why.
      await ctx.api
        .sendMessage(
          chatId,
          `${user.first_name}, your first message here needs a ${stake} refundable deposit. Open ${deepLink} to post.`,
        )
        .catch(() => {});
    }
  });
}

async function notifyOwner(ctx: Context, ownerTgId: number, chatId: number): Promise<void> {
  await ctx.api
    .sendMessage(
      ownerTgId,
      `Pail could not restrict a new member in chat ${chatId}. The bot needs to be an admin there with "Ban users" permission, or the gate is not actually running.`,
    )
    .catch(() => {});
}
