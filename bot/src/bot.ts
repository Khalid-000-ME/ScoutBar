import { Bot } from "grammy";
import { formatAmount } from "@pail/shared";
import type { Ledger, PolicyResolver, SelfRegulator } from "@pail/agent";
import type { BotConfig } from "./config.js";
import type { Store } from "./store.js";
import { registerJoinHandler } from "./handlers/join.js";
import { mintStakeToken, stakeUrl } from "./staketoken.js";
import { admitMember, registerPostHandler, restorePost, revokeMember, type PostQueue } from "./handlers/post.js";
import { registerAdminHandlers, type AdminDeps } from "./handlers/admin.js";
import { registerAppealHandler, type AppealDeps } from "./handlers/appeal.js";
import type { ChatActions } from "./pipeline.js";

/**
 * Bot wiring.
 *
 * Handler order matters: `/start` and the command handlers are registered
 * before the catch-all message handler, so a command in a gated group is never
 * mistaken for a first post and deleted.
 */

export interface BuildBotDeps {
  config: BotConfig;
  store: Store;
  ledger: Ledger;
  resolver: PolicyResolver;
  regulator: SelfRegulator;
  queue: PostQueue;
  writeEnsRecord: AdminDeps["writeEnsRecord"];
  openAppeal: AppealDeps["openAppeal"];
}

export function buildBot(deps: BuildBotDeps): Bot {
  const bot = new Bot(deps.config.botToken);

  // ---------------------------------------------------------------- /start //

  bot.command("start", async (ctx) => {
    if (ctx.chat?.type !== "private") return;

    // The deep-link payload carries the chat id the member just joined, so the
    // staking page opens already knowing which group's terms to quote.
    const payload = ctx.match?.toString().trim() ?? "";
    const chatId = Number(payload);

    if (!payload || Number.isNaN(chatId)) {
      await ctx.reply(
        [
          "Pail gates the first message in a Telegram group with a refundable deposit.",
          "",
          "An agent reads what you actually wrote. Genuine, and you get every cent back and post freely from then on. Shill, and it goes to the group.",
          "",
          "Join a gated group and I will send you the link to stake.",
        ].join("\n"),
      );
      return;
    }

    const group = await deps.store.getGroup(chatId);
    if (!group) {
      await ctx.reply("I do not gate that group.");
      return;
    }

    const stake = formatAmount(BigInt(group.stakeMinor));

    // A plain https link, not a `web_app` button. Telegram's blockchain
    // guidelines require any Mini App touching crypto to use TON exclusively
    // through TON Connect, and exempt ordinary bots with no Mini App component.
    // Pail settles in USDC on Hedera, so it stays on the exempt side of that
    // line: the deposit is taken in the user's own browser, and this bot never
    // opens a Mini App. The token proves to that page who is staking, since
    // leaving the Mini App also means leaving `initData` behind.
    const token = mintStakeToken({ chatId, tgUserId: ctx.from?.id ?? 0 }, deps.config.botToken);
    const url = stakeUrl(deps.config.publicBaseUrl, token);

    await ctx.reply(
      [
        `${group.title}`,
        "",
        `First message: ${stake}, refundable.`,
        group.rules ? `\nRules the judge is held to:\n${group.rules}` : "",
        "",
        "Stake, post, and get it all back if you meant it.",
        "",
        "The link opens in your browser and expires in 15 minutes.",
      ]
        .filter(Boolean)
        .join("\n"),
      {
        reply_markup: {
          inline_keyboard: [[{ text: `Stake ${stake}`, url }]],
        },
      },
    );
  });

  // Commands first, so the message handler never sees them.
  registerAdminHandlers(bot, {
    store: deps.store,
    ledger: deps.ledger,
    resolver: deps.resolver,
    regulator: deps.regulator,
    config: deps.config,
    writeEnsRecord: deps.writeEnsRecord,
  });
  registerAppealHandler(bot, { store: deps.store, config: deps.config, openAppeal: deps.openAppeal });

  registerJoinHandler(bot, deps.store, deps.config);
  registerPostHandler(bot, deps.store, deps.config, deps.queue);

  return bot;
}

/**
 * The chat side of the pipeline.
 *
 * Kept behind an interface so the pipeline can be reasoned about - and tested -
 * without a Telegram token, and so that every call that touches the group is in
 * one place rather than scattered through the judgment logic.
 */
export function chatActions(bot: Bot, store: Store): ChatActions {
  return {
    async admit(chatId, tgUserId) {
      await admitMember(bot, chatId, tgUserId);
    },

    async revoke(chatId, tgUserId) {
      await revokeMember(bot, chatId, tgUserId).catch((error: unknown) => {
        console.error(`[chat] could not revoke ${tgUserId} in ${chatId}:`, error);
      });
    },

    async restorePost(chatId, tgUserId, text) {
      const member = await bot.api.getChatMember(chatId, tgUserId).catch(() => null);
      const displayName = member?.user.first_name ?? "A new member";
      await restorePost(bot, chatId, displayName, text);
    },

    async ban(chatId, tgUserId) {
      await bot.api.banChatMember(chatId, tgUserId).catch((error: unknown) => {
        console.error(`[chat] could not ban ${tgUserId} in ${chatId}:`, error);
      });
    },

    async notify(tgUserId, text) {
      await bot.api
        .sendMessage(tgUserId, text, { link_preview_options: { is_disabled: true } })
        .catch((error: unknown) => {
          // A sender who blocked the bot still gets their refund; they just do
          // not get told. The settlement is on-chain either way.
          console.error(`[chat] could not DM ${tgUserId}:`, error);
        });
    },
  };
}

/** Marks a member as having staked, so their next post is held rather than deleted. */
export async function markStaked(
  store: Store,
  input: { chatId: number; tgUserId: number; escrowId: string; messageId: string; walletAddr: `0x${string}` },
): Promise<void> {
  const existing = await store.getMembership(input.chatId, input.tgUserId);
  await store.upsertMembership({
    chatId: input.chatId,
    tgUserId: input.tgUserId,
    state: "staked_pending",
    escrowId: input.escrowId,
    messageId: input.messageId,
    firstPostMessageId: existing?.firstPostMessageId ?? null,
    firstPostText: existing?.firstPostText ?? null,
    walletAddr: input.walletAddr,
    clearedAt: null,
    postsSinceCleared: 0,
    strikes: 0,
    updatedAt: new Date().toISOString(),
  });
}
