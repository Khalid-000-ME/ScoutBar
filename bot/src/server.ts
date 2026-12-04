import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { webhookCallback } from "grammy";
import {
  HcsWriter,
  Ledger,
  PolicyResolver,
  SelfRegulator,
  SettlementProposer,
  SettlementRelayer,
} from "@pail/agent";
import { loadConfig } from "./config.js";
import { SqliteStore } from "./store.js";
import { buildBot, chatActions, markStaked } from "./bot.js";
import { auditMemberPost } from "./audit.js";
import { processStakedMessage, type PipelineDeps } from "./pipeline.js";
import { sealBody } from "./crypto.js";
import { verifyWebhookSecret } from "./initdata.js";
import { StakeTokenError, verifyStakeToken } from "./staketoken.js";
import type { PostQueue } from "./handlers/post.js";

/**
 * The bot process.
 *
 * Two endpoints and a loop:
 *
 *   POST /telegram/webhook  updates from Telegram, secret-token checked
 *   POST /api/quote         the staking page asking what this group costs
 *   POST /api/staked        the staking page reporting a confirmed deposit
 *   expiry sweep            refunds anything the judge missed
 *
 * The expiry sweep is a safety net, not the mechanism. The escrow's `expire()`
 * is permissionless and a Hedera Scheduled Transaction calls it at the deadline,
 * so a sender's deposit comes back whether or not this process is running. This
 * loop only makes it prompt.
 */

const config = loadConfig();

mkdirSync(path.dirname(config.databaseFile), { recursive: true });
const store = new SqliteStore(config.databaseFile);

const hcs = new HcsWriter({
  network: config.hederaNetwork,
  agentAccountId: config.agentHederaId,
  agentPrivateKey: config.agentHederaKey,
  verdictsTopicId: config.hcsVerdictsTopic,
  ledgerTopicId: config.hcsLedgerTopic,
});

const ledger = new Ledger(store, hcs);

const resolver = new PolicyResolver({ network: "sepolia", rpcUrl: config.sepoliaRpcUrl });

const regulator = new SelfRegulator({
  rpcUrl: config.sepoliaRpcUrl,
  resolverAddress: config.ensResolver,
  node: config.ensNode,
  agentPrivateKey: config.agentEvmKey,
});

const proposer = new SettlementProposer({
  rpcUrl: config.sepoliaRpcUrl,
  accountAddress: config.bloxchainAccount,
  registryAddress: config.settlementRegistry,
  agentPrivateKey: config.agentEvmKey,
  forfeitReviewThresholdMinor: config.forfeitReviewThresholdMinor,
});

const relayer = new SettlementRelayer({
  network: config.hederaNetwork,
  rpcUrl: config.hederaRpcUrl,
  escrowAddress: config.escrowAddress,
  relayerPrivateKey: config.relayerPrivateKey,
});

/**
 * One judgment at a time.
 *
 * Settlements are sequential transactions from a single relayer key, so running
 * them concurrently just produces nonce collisions. Telegram also rate-limits
 * group API calls at roughly twenty a minute, which a burst of joins would blow
 * through; a queue is the simplest thing that respects both.
 */
class SerialQueue implements PostQueue {
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private readonly run: (input: QueueItem) => Promise<void>,
    private readonly runAudit: (input: AuditItem) => Promise<void>,
  ) {}

  async enqueue(input: QueueItem): Promise<void> {
    this.chain = this.chain.then(() =>
      this.run(input).catch((error: unknown) => {
        console.error("[queue] judgment failed:", error);
      }),
    );
    return this.chain;
  }

  /**
   * Audits join the same queue, behind the staked messages.
   *
   * They share the relayer only indirectly - an audit never settles anything -
   * but they do share the Telegram rate limit, and a staked sender is waiting on
   * their money while an audited member is not. Last in line is the right place
   * for work nobody is blocked on. The returned promise is not awaited by the
   * caller, so a failure is logged here rather than thrown into the chat.
   */
  async enqueueAudit(input: AuditItem): Promise<void> {
    this.chain = this.chain.then(() =>
      this.runAudit(input).catch((error: unknown) => {
        console.error("[queue] audit failed:", error);
      }),
    );
  }
}

interface QueueItem {
  chatId: number;
  tgUserId: number;
  text: string;
  messageId: number;
}

interface AuditItem extends QueueItem {
  senderLabel: string;
}

const queue = new SerialQueue(async (item) => {
  const group = await store.getGroup(item.chatId);
  if (!group) return;

  const membership = await store.getMembership(item.chatId, item.tgUserId);
  if (!membership?.messageId) return;

  const stored = await store.getMessage(membership.messageId);
  if (!stored || stored.verdict) return;

  // The text came in after the stake, so the stored commitment is sealed here
  // against the body that will actually be judged.
  const sealed = sealBody(item.text, config.encryptionKey);
  const message = { ...stored, bodyCiphertext: sealed.ciphertext, bodyHash: sealed.bodyHash };

  await processStakedMessage(pipelineDeps, { message, group, tgUserId: item.tgUserId });
},
async (item) => {
  const group = await store.getGroup(item.chatId);
  if (!group) return;

  const membership = await store.getMembership(item.chatId, item.tgUserId);
  if (membership?.state !== "member") return;

  const result = await auditMemberPost(
    {
      store,
      ledger,
      regulator,
      chat: pipelineDeps.chat,
      auditRate: config.auditRate,
    },
    {
      membership,
      group,
      text: item.text,
      senderLabel: item.senderLabel,
      messageId: item.messageId,
    },
  );

  // Withdrawing a clearance has to touch Telegram too, or the member keeps the
  // permissions they were just told they had lost.
  if (result.action === "revoked") {
    await pipelineDeps.chat.revoke(item.chatId, item.tgUserId);
  }
});

const bot = buildBot({
  config,
  store,
  ledger,
  resolver,
  regulator,
  queue,
  async writeEnsRecord(key, value) {
    // Owner-scoped writes go through the ENS scripts, not the agent key - the
    // agent is delegated to write the refund rate and nothing else.
    throw new Error(
      `Set ${key} with the ENS script rather than the bot: npm run ens:set -w @pail/ens -- --key ${key} --value "${value}"`,
    );
  },
  async openAppeal(message) {
    throw new Error(
      `Appeals are opened from the status page: ${config.publicBaseUrl}/app/status/${message.id}`,
    );
  },
});

const pipelineDeps: PipelineDeps = {
  store,
  ledger,
  hcs,
  proposer,
  relayer,
  regulator,
  chat: chatActions(bot, store),
  encryptionKey: config.encryptionKey,
  judgeName: config.judgeName,
  hbarUsdPrice: config.hbarUsdPrice,
};

// ------------------------------------------------------------------ server //

const handleWebhook = webhookCallback(bot, "http");

/**
 * The staking page is its own origin.
 *
 * As a Mini App it was served inside Telegram and same-origin did not come up.
 * A plain web page has to be allowed explicitly, and it is allowed by name: a
 * wildcard here would let any site a user happens to have open post deposits on
 * their behalf, and the token in the fragment is exactly the kind of thing a
 * hostile page would like to spend.
 */
const corsHeaders = (): Record<string, string> => ({
  "access-control-allow-origin": new URL(config.publicBaseUrl).origin,
  "access-control-allow-headers": "content-type",
  "access-control-allow-methods": "POST, OPTIONS",
  vary: "origin",
});

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  if (req.method === "GET" && url.pathname === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, network: config.hederaNetwork }));
    return;
  }

  if (req.method === "POST" && url.pathname === "/telegram/webhook") {
    // Telegram echoes the secret token set with setWebhook. Without this check
    // the endpoint is open, and a forged "message" here starts a judgment that
    // moves money.
    const header = req.headers["x-telegram-bot-api-secret-token"];
    if (!verifyWebhookSecret(typeof header === "string" ? header : undefined, config.webhookSecret)) {
      res.writeHead(401).end("unauthorized");
      return;
    }
    await handleWebhook(req, res);
    return;
  }

  // What the staking page needs before it can ask for money: whose group this
  // is, what it costs, and the rules the judge will be held to. Behind the same
  // token as the deposit itself, because a group's price and rules are not
  // something a stranger should be able to enumerate by guessing chat ids.
  if (req.method === "POST" && url.pathname === "/api/quote") {
    try {
      const body = (await readJson(req)) as { stakeToken?: string };
      const claim = verifyStakeToken(body.stakeToken ?? "", config.botToken);

      const group = await store.getGroup(claim.chatId);
      if (!group) {
        res.writeHead(404, { "content-type": "application/json", ...corsHeaders() });
        res.end(JSON.stringify({ error: "unknown group" }));
        return;
      }

      res.writeHead(200, { "content-type": "application/json", ...corsHeaders() });
      res.end(
        JSON.stringify({
          title: group.title,
          ensName: group.ensName,
          stakeMinor: group.stakeMinor,
          rules: group.rules,
          topics: group.topics,
          slaSeconds: group.slaSeconds,
          treasury: group.treasury,
          chainId: config.hederaNetwork === "mainnet" ? 295 : 296,
          usdc: config.usdcAddress,
          escrow: config.escrowAddress,
        }),
      );
    } catch (error) {
      const known = error instanceof StakeTokenError;
      if (!known) console.error("[api/quote]", error);
      res.writeHead(known ? 401 : 500, { "content-type": "application/json", ...corsHeaders() });
      res.end(JSON.stringify({ error: known ? error.message : "could not load the group" }));
    }
    return;
  }

  if (req.method === "OPTIONS" && (url.pathname === "/api/staked" || url.pathname === "/api/quote")) {
    res.writeHead(204, corsHeaders()).end();
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/staked") {
    try {
      const body = (await readJson(req)) as {
        stakeToken?: string;
        escrowId?: string;
        walletAddr?: `0x${string}`;
      };

      // Never trust the client's claim about who it is. The token was minted
      // into a DM that only this account could have received, and it names the
      // group as well as the user - so the page cannot stake someone into a
      // group the bot did not invite them to, even with a valid token.
      const claim = verifyStakeToken(body.stakeToken ?? "", config.botToken);

      if (!body.escrowId || !body.walletAddr) {
        res.writeHead(400, { "content-type": "application/json", ...corsHeaders() });
        res.end(JSON.stringify({ error: "escrowId and walletAddr are required" }));
        return;
      }

      const group = await store.getGroup(claim.chatId);
      if (!group) {
        res.writeHead(404).end(JSON.stringify({ error: "unknown group" }));
        return;
      }

      const messageId = crypto.randomUUID();
      const now = new Date();

      // A placeholder until the sender writes something. It used to be sealed
      // and its hash sent to the escrow as a "commitment", which committed to
      // nothing: the deposit is paid before the message exists. The real hash is
      // sealed in the queue and recorded on-chain by settle().
      const sealed = sealBody("", config.encryptionKey);

      await store.insertMessage({
        id: messageId,
        recipientName: group.ensName,
        recipientAddr: group.treasury,
        senderLabel: `tg:${claim.tgUserId}`,
        senderAddr: body.walletAddr,
        subject: null,
        bodyCiphertext: sealed.ciphertext,
        bodyHash: sealed.bodyHash,
        stakeAsset: config.usdcAddress,
        stakeAmount: group.stakeMinor,
        escrowId: body.escrowId,
        chainId: config.hederaNetwork === "mainnet" ? 295 : 296,
        createdAt: now.toISOString(),
        slaDeadline: new Date(now.getTime() + group.slaSeconds * 1000).toISOString(),
        verdict: null,
        reasonCode: null,
        reasonText: null,
        confidence: null,
        judgedBy: null,
        judgedAt: null,
        inferenceCostUsd: null,
        hcsSeq: null,
        govTxId: null,
        settleTxHash: null,
        appeal: null,
      });

      await markStaked(store, {
        chatId: claim.chatId,
        tgUserId: claim.tgUserId,
        escrowId: body.escrowId,
        messageId,
        walletAddr: body.walletAddr,
      });

      // The member can now post once; the next thing they write is held and
      // judged rather than deleted.
      await bot.api.restrictChatMember(claim.chatId, claim.tgUserId, {
        can_send_messages: true,
        can_send_other_messages: false,
        can_add_web_page_previews: false,
        can_send_polls: false,
        can_invite_users: false,
        can_change_info: false,
        can_pin_messages: false,
      });

      res.writeHead(200, { "content-type": "application/json", ...corsHeaders() });
      res.end(JSON.stringify({ messageId, slaSeconds: group.slaSeconds }));
    } catch (error) {
      console.error("[api/staked]", error);
      // A bad token is the caller's fault and they are told so. Anything else
      // is ours, and returning 401 for it would send someone hunting a login
      // problem that does not exist.
      if (error instanceof StakeTokenError) {
        res.writeHead(401, { "content-type": "application/json", ...corsHeaders() });
        res.end(JSON.stringify({ error: error.message }));
      } else {
        res.writeHead(500, { "content-type": "application/json", ...corsHeaders() });
        res.end(JSON.stringify({ error: "could not record the deposit" }));
      }
    }
    return;
  }

  res.writeHead(404).end("not found");
});

// ------------------------------------------------------------ expiry sweep //

const SWEEP_INTERVAL_MS = 60_000;

setInterval(() => {
  void (async () => {
    const overdue = await store.pendingPastDeadline(new Date());
    for (const message of overdue) {
      // Record it as judged so the sweep does not retry forever. The refund
      // itself is the chain's job, not this process's.
      await store.updateMessage(message.id, {
        verdict: "refund",
        reasonCode: "SLA_EXPIRED",
        reasonText: "No verdict arrived in time, so your deposit returned automatically.",
        judgedAt: new Date().toISOString(),
      });
      console.log(`[sweep] ${message.id} passed its SLA; expire() will refund escrow ${message.escrowId}`);
    }
  })().catch((error: unknown) => console.error("[sweep]", error));
}, SWEEP_INTERVAL_MS);

// ----------------------------------------------------------------- startup //

async function main(): Promise<void> {
  // Seed the rolling window so a restart is not a reset.
  const groups = await store.listGroups();
  const history = (await Promise.all(groups.map((group) => store.recentVerdicts(group.chatId, 50)))).flat();
  regulator.seed(history);

  const webhookUrl = `${config.publicBaseUrl}/telegram/webhook`;
  await bot.api.setWebhook(webhookUrl, {
    secret_token: config.webhookSecret,
    // chat_member is NOT delivered by default. Without it listed here the join
    // handler never fires and the gate silently does nothing - which is the
    // single easiest way to lose a day on this.
    allowed_updates: ["message", "edited_message", "chat_member", "my_chat_member", "callback_query"],
  });

  server.listen(config.port, () => {
    console.log(`Pail bot listening on :${config.port}`);
    console.log(`webhook -> ${webhookUrl}`);
    console.log(`relayer -> ${relayer.relayerAddress}`);
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
