import type { Bot } from "grammy";
import { addressUrl, formatAmount, topicUrl, truncate, type GroupPolicy } from "@pail/shared";
import type { Ledger, PolicyResolver, SelfRegulator } from "@pail/agent";
import type { Store } from "../store.js";
import type { BotConfig } from "../config.js";

/**
 * Owner commands, run in the group.
 *
 * `/setup` is the only one that creates anything. The rest write ENS records,
 * which means the group's terms are public and a sender can read the same price
 * and the same rules the judge is held to. That is the property worth protecting
 * here: nothing about what a stranger is charged lives only in this server.
 */

export interface AdminDeps {
  store: Store;
  ledger: Ledger;
  resolver: PolicyResolver;
  regulator: SelfRegulator;
  config: BotConfig;
  /** Writes an ENS text record as the name's owner. Not the agent's key. */
  writeEnsRecord(key: string, value: string): Promise<string>;
}

export function registerAdminHandlers(bot: Bot, deps: AdminDeps): void {
  const isOwner = async (chatId: number, userId: number): Promise<boolean> => {
    const group = await deps.store.getGroup(chatId);
    if (group) return group.ownerTgId === userId;
    // Before setup there is no stored owner, so fall back to Telegram's own
    // answer rather than letting anyone run /setup on someone else's group.
    const member = await bot.api.getChatMember(chatId, userId).catch(() => null);
    return member?.status === "creator" || member?.status === "administrator";
  };

  bot.command("setup", async (ctx) => {
    const chatId = ctx.chat?.id;
    const userId = ctx.from?.id;
    if (!chatId || !userId) return;
    if (ctx.chat?.type === "private") {
      await ctx.reply("Run /setup inside the group you want to gate.");
      return;
    }
    if (!(await isOwner(chatId, userId))) {
      await ctx.reply("Only an admin of this group can run /setup.");
      return;
    }

    // Prove the three Bot API calls the gate depends on actually work here,
    // before telling the owner it is on. A group where the bot is not an admin
    // must fail loudly rather than look configured.
    const me = await ctx.api.getChatMember(chatId, ctx.me.id).catch(() => null);
    const canRestrict =
      me?.status === "administrator" && me.can_restrict_members === true && me.can_delete_messages === true;
    if (!canRestrict) {
      await ctx.reply(
        [
          "Pail is not an admin here yet, so the gate is not running.",
          "",
          'Make the bot an admin with "Ban users" and "Delete messages", then run /setup again.',
        ].join("\n"),
      );
      return;
    }

    const ensName = ctx.match?.toString().trim() || deps.config.judgeName.replace(/^gate\./, "");

    const group: GroupPolicy = {
      chatId,
      title: ctx.chat?.title ?? "this group",
      ensName,
      ownerTgId: userId,
      stakeMinor: "500000",
      firstMessageOnly: true,
      topics: [],
      rules: "",
      treasury: deps.config.bloxchainAccount,
      slaSeconds: 600,
      createdAt: new Date().toISOString(),
    };
    await deps.store.upsertGroup(group);

    await ctx.reply(
      [
        `Gate is on for ${group.title}.`,
        "",
        `Stake: ${formatAmount(BigInt(group.stakeMinor))} for a first message, refunded if it is genuine.`,
        `Published at: ${ensName}`,
        "",
        "Set the rules next - the agent is held to exactly this text, and it is published on-chain:",
        "/rules Ask real questions. No token promotion.",
      ].join("\n"),
    );
  });

  bot.command("price", async (ctx) => {
    const chatId = ctx.chat?.id;
    const userId = ctx.from?.id;
    if (!chatId || !userId || !(await isOwner(chatId, userId))) return;

    const group = await deps.store.getGroup(chatId);
    if (!group) {
      await ctx.reply("Run /setup first.");
      return;
    }

    const raw = ctx.match?.toString().trim() ?? "";
    const amount = Number(raw);
    if (!raw || Number.isNaN(amount) || amount <= 0) {
      await ctx.reply("Usage: /price 0.50");
      return;
    }

    const minor = BigInt(Math.round(amount * 1e6));
    // The contract enforces this floor too; checking here means the owner gets
    // a sentence instead of a reverted transaction.
    if (minor < 250_000n) {
      await ctx.reply(
        "The minimum is 0.25 USDC. Below that a stake cannot cover the cost of judging the message it pays for.",
      );
      return;
    }

    await deps.store.upsertGroup({ ...group, stakeMinor: minor.toString() });
    try {
      const tx = await deps.writeEnsRecord("pail:price", minor.toString());
      deps.resolver.invalidate(group.ensName);
      await ctx.reply(`Stake is now ${formatAmount(minor)}, published at ${group.ensName}.\n${tx}`);
    } catch (error) {
      await ctx.reply(
        `Stake is now ${formatAmount(minor)} locally, but the ENS write failed, so the published price is stale: ${String(error)}`,
      );
    }
  });

  bot.command("rules", async (ctx) => {
    const chatId = ctx.chat?.id;
    const userId = ctx.from?.id;
    if (!chatId || !userId || !(await isOwner(chatId, userId))) return;

    const group = await deps.store.getGroup(chatId);
    if (!group) {
      await ctx.reply("Run /setup first.");
      return;
    }

    const rules = ctx.match?.toString().trim() ?? "";
    if (!rules) {
      await ctx.reply(`Current rules:\n\n${group.rules || "(none set)"}`);
      return;
    }
    if (rules.length > 600) {
      await ctx.reply(`That is ${rules.length} characters. Keep the rules under 600.`);
      return;
    }

    await deps.store.upsertGroup({ ...group, rules });
    try {
      const tx = await deps.writeEnsRecord("pail:rules", rules);
      deps.resolver.invalidate(group.ensName);
      await ctx.reply(
        [
          "Rules updated, and published at " + group.ensName + ".",
          "",
          "The judge is given this text verbatim, so anyone can read the instructions it is working from.",
          tx,
        ].join("\n"),
      );
    } catch (error) {
      await ctx.reply(`Rules updated locally, but the ENS write failed: ${String(error)}`);
    }
  });

  bot.command("topics", async (ctx) => {
    const chatId = ctx.chat?.id;
    const userId = ctx.from?.id;
    if (!chatId || !userId || !(await isOwner(chatId, userId))) return;

    const group = await deps.store.getGroup(chatId);
    if (!group) return;

    const raw = ctx.match?.toString().trim() ?? "";
    if (!raw) {
      await ctx.reply(`Topics: ${group.topics.join(", ") || "(none declared)"}`);
      return;
    }
    const topics = raw.split(";").map((topic) => topic.trim()).filter(Boolean);
    await deps.store.upsertGroup({ ...group, topics });
    try {
      await deps.writeEnsRecord("pail:topics", topics.join(";"));
      deps.resolver.invalidate(group.ensName);
    } catch (error) {
      console.error("[admin] topics ENS write failed:", error);
    }
    await ctx.reply(`Topics: ${topics.join(", ")}`);
  });

  /**
   * `/health` - the one command anybody in the group can run.
   *
   * It exists so the gate is accountable to the people it gates: the refund
   * rate, how many members it has cleared, what the treasury holds, and a link
   * to the public verdict log. A gatekeeper that cannot be audited by the group
   * it serves is just a moderator with a wallet.
   */
  bot.command("health", async (ctx) => {
    const chatId = ctx.chat?.id;
    if (!chatId) return;

    const group = await deps.store.getGroup(chatId);
    if (!group) {
      await ctx.reply("Pail is not set up in this group.");
      return;
    }

    const [cleared, summary] = await Promise.all([
      deps.store.countCleared(chatId),
      deps.ledger.summary(),
    ]);
    const rate = deps.regulator.refundRate;
    const chainId = deps.config.hederaNetwork === "mainnet" ? 295 : 296;

    await ctx.reply(
      [
        `${group.title} - gate status`,
        "",
        `Stake            ${formatAmount(BigInt(group.stakeMinor))}, first message only`,
        `Refund rate      ${rate === null ? "no verdicts yet" : `${(rate * 100).toFixed(0)}%`}`,
        `Members cleared  ${cleared}`,
        `To the group     ${formatAmount(BigInt(summary.revenueMinor))}`,
        `Agent's costs    ${formatAmount(BigInt(summary.costMinor), "USD")}`,
        deps.regulator.strictMode
          ? "\nThe gate is currently holding itself to a raised bar, because its recent refund rate fell below its floor."
          : "",
        "",
        `Verdict log      ${topicUrl(chainId, deps.config.hcsVerdictsTopic)}`,
        `Treasury         ${addressUrl(11155111, group.treasury)}`,
        `Published at     ${group.ensName}`,
        `Ledger           ${deps.config.publicBaseUrl}/ledger`,
      ]
        .filter(Boolean)
        .join("\n"),
      { link_preview_options: { is_disabled: true } },
    );
  });

  bot.command("rate", async (ctx) => {
    const rate = deps.regulator.refundRate;
    await ctx.reply(
      rate === null
        ? "No verdicts yet."
        : `Refund rate over the last ${50} verdicts: ${(rate * 100).toFixed(0)}%.`,
    );
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(
      [
        "Pail gates the first message in a group with a refundable deposit.",
        "",
        "Anyone:",
        "/health   refund rate, members cleared, treasury, verdict log",
        "/appeal   contest a forfeit, in a DM to this bot",
        "",
        "Group admins:",
        "/setup <name.eth>   turn the gate on",
        "/price 0.50         set the stake",
        "/rules <text>       set the rules the judge is held to",
        "/topics a; b; c     declare what the group is for",
      ].join("\n"),
    );
  });

  /** Shown in the status line on the group page. */
  bot.catch((error) => {
    console.error(`[bot] ${truncate(String(error.message ?? error), 200, 0)}`);
  });
}
