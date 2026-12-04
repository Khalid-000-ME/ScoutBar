import { DatabaseSync } from "node:sqlite";
import type { GroupPolicy, LedgerRow, Membership, MembershipState, Message, Verdict } from "@pail/shared";
import type { LedgerStore } from "@pail/agent";

/**
 * Local state.
 *
 * One thing in here is sensitive and shapes the whole schema: the mapping from a
 * Telegram user id to a wallet address. That mapping is what lets the bot
 * recognise a cleared member when they post again, and it is exactly what must
 * never be published. The verdict log
 * on HCS carries the body hash and the outcome; this table carries the identity;
 * nothing joins the two in public.
 *
 * SQLite via `node:sqlite` so a clean clone runs with no database to provision
 * and no native module to build. The `Store` interface is the seam: swapping in
 * Postgres for a longer-lived deployment means one new implementation and no
 * changes above it.
 */

export interface Store extends LedgerStore {
  upsertGroup(group: GroupPolicy): Promise<void>;
  getGroup(chatId: number): Promise<GroupPolicy | null>;
  getGroupByEnsName(ensName: string): Promise<GroupPolicy | null>;
  listGroups(): Promise<GroupPolicy[]>;

  getMembership(chatId: number, tgUserId: number): Promise<Membership | null>;
  upsertMembership(membership: Membership): Promise<void>;
  countCleared(chatId: number): Promise<number>;

  insertMessage(message: Message): Promise<void>;
  getMessage(id: string): Promise<Message | null>;
  getMessageByEscrowId(escrowId: string, chainId: number): Promise<Message | null>;
  updateMessage(id: string, patch: Partial<Message>): Promise<void>;
  recentVerdicts(chatId: number, limit: number): Promise<Verdict[]>;
  pendingPastDeadline(now: Date): Promise<Message[]>;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS groups (
  chat_id            INTEGER PRIMARY KEY,
  title              TEXT    NOT NULL,
  ens_name           TEXT    NOT NULL UNIQUE,
  owner_tg_id        INTEGER NOT NULL,
  stake_minor        TEXT    NOT NULL,
  first_message_only INTEGER NOT NULL DEFAULT 1,
  topics             TEXT    NOT NULL DEFAULT '',
  rules              TEXT    NOT NULL DEFAULT '',
  treasury           TEXT    NOT NULL,
  sla_seconds        INTEGER NOT NULL,
  created_at         TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  chat_id               INTEGER NOT NULL,
  tg_user_id            INTEGER NOT NULL,
  state                 TEXT    NOT NULL,
  escrow_id             TEXT,
  message_id            TEXT,
  first_post_message_id INTEGER,
  first_post_text       TEXT,
  wallet_addr           TEXT,
  cleared_at            TEXT,
  posts_since_cleared   INTEGER NOT NULL DEFAULT 0,
  strikes               INTEGER NOT NULL DEFAULT 0,
  updated_at            TEXT    NOT NULL,
  PRIMARY KEY (chat_id, tg_user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id                 TEXT PRIMARY KEY,
  chat_id            INTEGER,
  recipient_name     TEXT    NOT NULL,
  recipient_addr     TEXT    NOT NULL,
  sender_label       TEXT    NOT NULL,
  sender_addr        TEXT,
  subject            TEXT,
  body_ciphertext    TEXT    NOT NULL,
  body_hash          TEXT    NOT NULL,
  stake_asset        TEXT    NOT NULL,
  stake_amount       TEXT    NOT NULL,
  escrow_id          TEXT    NOT NULL,
  chain_id           INTEGER NOT NULL,
  created_at         TEXT    NOT NULL,
  sla_deadline       TEXT    NOT NULL,
  verdict            TEXT,
  reason_code        TEXT,
  reason_text        TEXT,
  confidence         REAL,
  judged_by          TEXT,
  judged_at          TEXT,
  inference_cost_usd TEXT,
  hcs_seq            TEXT,
  gov_tx_id          TEXT,
  settle_tx_hash     TEXT,
  appeal_json        TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS messages_escrow ON messages (chain_id, escrow_id);
CREATE INDEX IF NOT EXISTS messages_pending ON messages (verdict, sla_deadline);

CREATE TABLE IF NOT EXISTS ledger (
  rowid_seq       INTEGER PRIMARY KEY AUTOINCREMENT,
  seq             TEXT,
  kind            TEXT NOT NULL,
  ref             TEXT NOT NULL,
  category        TEXT NOT NULL,
  amount_minor    TEXT NOT NULL,
  balance_after   TEXT NOT NULL,
  asset           TEXT NOT NULL,
  chain_id        INTEGER,
  tx_hash         TEXT,
  model           TEXT,
  ts              TEXT NOT NULL
);
`;

type Row = Record<string, unknown>;

const str = (value: unknown): string => String(value ?? "");
const nstr = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));
const num = (value: unknown): number => Number(value ?? 0);
const nnum = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

export class SqliteStore implements Store {
  private readonly db: DatabaseSync;

  constructor(filename = "data/pail.sqlite") {
    this.db = new DatabaseSync(filename);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec(SCHEMA);
    this.migrate();
  }

  /**
   * Columns added after the first databases were created.
   *
   * `CREATE TABLE IF NOT EXISTS` will not add a column to a table that already
   * exists, so a database from before probation would read `posts_since_cleared`
   * as undefined and silently treat every cleared member as if they had never
   * posted. Adding the column explicitly, and ignoring the duplicate-column
   * error, is the whole migration.
   */
  private migrate(): void {
    const additions = [
      "ALTER TABLE memberships ADD COLUMN posts_since_cleared INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE memberships ADD COLUMN strikes INTEGER NOT NULL DEFAULT 0",
    ];
    for (const statement of additions) {
      try {
        this.db.exec(statement);
      } catch {
        // Already present. SQLite has no ADD COLUMN IF NOT EXISTS.
      }
    }
  }

  // ---------------------------------------------------------------- groups //

  async upsertGroup(group: GroupPolicy): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO groups (chat_id, title, ens_name, owner_tg_id, stake_minor, first_message_only,
                             topics, rules, treasury, sla_seconds, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(chat_id) DO UPDATE SET
           title = excluded.title,
           ens_name = excluded.ens_name,
           owner_tg_id = excluded.owner_tg_id,
           stake_minor = excluded.stake_minor,
           first_message_only = excluded.first_message_only,
           topics = excluded.topics,
           rules = excluded.rules,
           treasury = excluded.treasury,
           sla_seconds = excluded.sla_seconds`,
      )
      .run(
        group.chatId,
        group.title,
        group.ensName,
        group.ownerTgId,
        group.stakeMinor,
        group.firstMessageOnly ? 1 : 0,
        group.topics.join(";"),
        group.rules,
        group.treasury,
        group.slaSeconds,
        group.createdAt,
      );
  }

  async getGroup(chatId: number): Promise<GroupPolicy | null> {
    const row = this.db.prepare("SELECT * FROM groups WHERE chat_id = ?").get(chatId) as Row | undefined;
    return row ? this.toGroup(row) : null;
  }

  async getGroupByEnsName(ensName: string): Promise<GroupPolicy | null> {
    const row = this.db.prepare("SELECT * FROM groups WHERE ens_name = ?").get(ensName) as Row | undefined;
    return row ? this.toGroup(row) : null;
  }

  async listGroups(): Promise<GroupPolicy[]> {
    const rows = this.db.prepare("SELECT * FROM groups ORDER BY created_at").all() as Row[];
    return rows.map((row) => this.toGroup(row));
  }

  private toGroup(row: Row): GroupPolicy {
    return {
      chatId: num(row.chat_id),
      title: str(row.title),
      ensName: str(row.ens_name),
      ownerTgId: num(row.owner_tg_id),
      stakeMinor: str(row.stake_minor),
      firstMessageOnly: num(row.first_message_only) === 1,
      topics: str(row.topics).split(";").filter(Boolean),
      rules: str(row.rules),
      treasury: str(row.treasury) as `0x${string}`,
      slaSeconds: num(row.sla_seconds),
      createdAt: str(row.created_at),
    };
  }

  // ----------------------------------------------------------- memberships //

  async getMembership(chatId: number, tgUserId: number): Promise<Membership | null> {
    const row = this.db
      .prepare("SELECT * FROM memberships WHERE chat_id = ? AND tg_user_id = ?")
      .get(chatId, tgUserId) as Row | undefined;
    if (!row) return null;
    return {
      chatId: num(row.chat_id),
      tgUserId: num(row.tg_user_id),
      state: str(row.state) as MembershipState,
      escrowId: nstr(row.escrow_id),
      messageId: nstr(row.message_id),
      firstPostMessageId: nnum(row.first_post_message_id),
      firstPostText: nstr(row.first_post_text),
      walletAddr: nstr(row.wallet_addr) as `0x${string}` | null,
      clearedAt: nstr(row.cleared_at),
      postsSinceCleared: num(row.posts_since_cleared),
      strikes: num(row.strikes),
      updatedAt: str(row.updated_at),
    };
  }

  async upsertMembership(membership: Membership): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO memberships (chat_id, tg_user_id, state, escrow_id, message_id,
                                  first_post_message_id, first_post_text, wallet_addr,
                                  cleared_at, posts_since_cleared, strikes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(chat_id, tg_user_id) DO UPDATE SET
           state = excluded.state,
           escrow_id = excluded.escrow_id,
           message_id = excluded.message_id,
           first_post_message_id = excluded.first_post_message_id,
           first_post_text = excluded.first_post_text,
           wallet_addr = excluded.wallet_addr,
           cleared_at = excluded.cleared_at,
           posts_since_cleared = excluded.posts_since_cleared,
           strikes = excluded.strikes,
           updated_at = excluded.updated_at`,
      )
      .run(
        membership.chatId,
        membership.tgUserId,
        membership.state,
        membership.escrowId,
        membership.messageId,
        membership.firstPostMessageId,
        membership.firstPostText,
        membership.walletAddr,
        membership.clearedAt,
        membership.postsSinceCleared,
        membership.strikes,
        membership.updatedAt,
      );
  }

  async countCleared(chatId: number): Promise<number> {
    const row = this.db
      .prepare("SELECT COUNT(*) AS n FROM memberships WHERE chat_id = ? AND state = 'member'")
      .get(chatId) as Row | undefined;
    return num(row?.n);
  }

  // -------------------------------------------------------------- messages //

  async insertMessage(message: Message & { chatId?: number }): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO messages (id, chat_id, recipient_name, recipient_addr, sender_label, sender_addr,
                               subject, body_ciphertext, body_hash, stake_asset, stake_amount,
                               escrow_id, chain_id, created_at, sla_deadline)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        message.id,
        message.chatId ?? null,
        message.recipientName,
        message.recipientAddr,
        message.senderLabel,
        message.senderAddr,
        message.subject,
        message.bodyCiphertext,
        message.bodyHash,
        message.stakeAsset,
        message.stakeAmount,
        message.escrowId,
        message.chainId,
        message.createdAt,
        message.slaDeadline,
      );
  }

  async getMessage(id: string): Promise<Message | null> {
    const row = this.db.prepare("SELECT * FROM messages WHERE id = ?").get(id) as Row | undefined;
    return row ? this.toMessage(row) : null;
  }

  async getMessageByEscrowId(escrowId: string, chainId: number): Promise<Message | null> {
    const row = this.db
      .prepare("SELECT * FROM messages WHERE escrow_id = ? AND chain_id = ?")
      .get(escrowId, chainId) as Row | undefined;
    return row ? this.toMessage(row) : null;
  }

  async updateMessage(id: string, patch: Partial<Message>): Promise<void> {
    const columns: Record<keyof Message & string, string> = {
      verdict: "verdict",
      reasonCode: "reason_code",
      reasonText: "reason_text",
      confidence: "confidence",
      judgedBy: "judged_by",
      judgedAt: "judged_at",
      inferenceCostUsd: "inference_cost_usd",
      hcsSeq: "hcs_seq",
      govTxId: "gov_tx_id",
      settleTxHash: "settle_tx_hash",
    } as Record<keyof Message & string, string>;

    const sets: string[] = [];
    const values: (string | number | null)[] = [];
    for (const [key, column] of Object.entries(columns)) {
      const value = (patch as Record<string, unknown>)[key];
      if (value === undefined) continue;
      sets.push(`${column} = ?`);
      values.push(value as string | number | null);
    }
    if (patch.appeal !== undefined) {
      sets.push("appeal_json = ?");
      values.push(patch.appeal ? JSON.stringify(patch.appeal) : null);
    }
    if (sets.length === 0) return;

    values.push(id);
    this.db.prepare(`UPDATE messages SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  }

  async recentVerdicts(chatId: number, limit: number): Promise<Verdict[]> {
    const rows = this.db
      .prepare(
        `SELECT verdict FROM messages
         WHERE chat_id = ? AND verdict IS NOT NULL
         ORDER BY judged_at DESC LIMIT ?`,
      )
      .all(chatId, limit) as Row[];
    // Reversed so the caller gets them oldest-first, which is what a rolling
    // window expects.
    return rows.map((row) => str(row.verdict) as Verdict).reverse();
  }

  async pendingPastDeadline(now: Date): Promise<Message[]> {
    const rows = this.db
      .prepare("SELECT * FROM messages WHERE verdict IS NULL AND sla_deadline < ?")
      .all(now.toISOString()) as Row[];
    return rows.map((row) => this.toMessage(row));
  }

  private toMessage(row: Row): Message {
    return {
      id: str(row.id),
      recipientName: str(row.recipient_name),
      recipientAddr: str(row.recipient_addr) as `0x${string}`,
      senderLabel: str(row.sender_label),
      senderAddr: nstr(row.sender_addr) as `0x${string}` | null,
      subject: nstr(row.subject),
      bodyCiphertext: str(row.body_ciphertext),
      bodyHash: str(row.body_hash) as `0x${string}`,
      stakeAsset: str(row.stake_asset) as `0x${string}`,
      stakeAmount: str(row.stake_amount),
      escrowId: str(row.escrow_id),
      chainId: num(row.chain_id),
      createdAt: str(row.created_at),
      slaDeadline: str(row.sla_deadline),
      verdict: nstr(row.verdict) as Verdict | null,
      reasonCode: nstr(row.reason_code) as Message["reasonCode"],
      reasonText: nstr(row.reason_text),
      confidence: nnum(row.confidence),
      judgedBy: nstr(row.judged_by),
      judgedAt: nstr(row.judged_at),
      inferenceCostUsd: nstr(row.inference_cost_usd),
      hcsSeq: nstr(row.hcs_seq),
      govTxId: nstr(row.gov_tx_id),
      settleTxHash: nstr(row.settle_tx_hash),
      appeal: row.appeal_json ? (JSON.parse(str(row.appeal_json)) as Message["appeal"]) : null,
    };
  }

  // ---------------------------------------------------------------- ledger //

  async append(row: LedgerRow): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO ledger (seq, kind, ref, category, amount_minor, balance_after,
                             asset, chain_id, tx_hash, model, ts)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        row.seq,
        row.kind,
        row.ref,
        row.category,
        row.amountMinor,
        row.balanceAfterMinor,
        row.asset,
        row.chainId,
        row.txHash,
        row.model,
        row.ts,
      );
  }

  async balanceMinor(): Promise<bigint> {
    const row = this.db
      .prepare("SELECT balance_after FROM ledger ORDER BY rowid_seq DESC LIMIT 1")
      .get() as Row | undefined;
    return row ? BigInt(str(row.balance_after)) : 0n;
  }

  async rows(limit = 1000): Promise<LedgerRow[]> {
    const rows = this.db
      .prepare("SELECT * FROM ledger ORDER BY rowid_seq DESC LIMIT ?")
      .all(limit) as Row[];
    return rows.map((row) => ({
      seq: nstr(row.seq),
      kind: str(row.kind) as "revenue" | "cost",
      ref: str(row.ref),
      category: str(row.category),
      amountMinor: str(row.amount_minor),
      balanceAfterMinor: str(row.balance_after),
      asset: str(row.asset),
      chainId: nnum(row.chain_id),
      txHash: nstr(row.tx_hash),
      model: nstr(row.model),
      ts: str(row.ts),
    }));
  }

  close(): void {
    this.db.close();
  }
}
