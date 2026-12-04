import {
  Client,
  PrivateKey,
  TopicCreateTransaction,
  TopicMessageSubmitTransaction,
  type TopicId,
} from "@hashgraph/sdk";
import { hcsVerdictSchema, hcsLedgerSchema, type HcsLedgerEntry, type HcsVerdict } from "@pail/shared";

/**
 * Hedera Consensus Service writes.
 *
 * Two topics: one for verdicts, one for the revenue and cost ledger. Both are
 * public and append-only, which is the point - a verdict log you can edit is a
 * database, and a database proves nothing about what the agent decided at the
 * time it decided it.
 *
 * The agent submits from its *own* Hedera account, not the operator's. That
 * account pays its own consensus fees out of the forfeits it earns, which is
 * what makes the profitability claim literal rather than rhetorical.
 */

export interface HcsConfig {
  network: "testnet" | "mainnet";
  /** The agent's own account, e.g. 0.0.12345. */
  agentAccountId: string;
  agentPrivateKey: string;
  verdictsTopicId: string;
  ledgerTopicId: string;
}

export interface SubmitReceipt {
  /** Consensus sequence number. Monotonic per topic, so gaps are detectable. */
  sequenceNumber: string;
  transactionId: string;
  /** Fee actually paid, in tinybars. Feeds the ledger's hcs_submit cost line. */
  feeTinybar: string | null;
}

export class HcsWriter {
  private readonly client: Client;
  private readonly verdictsTopic: string;
  private readonly ledgerTopic: string;

  constructor(config: HcsConfig) {
    this.client =
      config.network === "mainnet" ? Client.forMainnet() : Client.forTestnet();
    this.client.setOperator(config.agentAccountId, PrivateKey.fromStringED25519(config.agentPrivateKey));
    this.verdictsTopic = config.verdictsTopicId;
    this.ledgerTopic = config.ledgerTopicId;
  }

  /**
   * Publish a verdict.
   *
   * What goes in deliberately excludes the Telegram user id. The body hash and
   * the outcome are public; the mapping from a wallet to a Telegram account
   * stays in the operator's own database. Publishing that mapping would turn an
   * audit log into a deanonymisation tool, and nothing about the claim this log
   * is making requires it.
   */
  async submitVerdict(record: HcsVerdict): Promise<SubmitReceipt> {
    const payload = hcsVerdictSchema.parse(record);
    return this.submit(this.verdictsTopic, payload);
  }

  async submitLedgerEntry(entry: HcsLedgerEntry): Promise<SubmitReceipt> {
    const payload = hcsLedgerSchema.parse(entry);
    return this.submit(this.ledgerTopic, payload);
  }

  private async submit(topicId: string | TopicId, payload: unknown): Promise<SubmitReceipt> {
    const message = JSON.stringify(payload);
    if (Buffer.byteLength(message, "utf8") > 1024) {
      // The SDK chunks past this, which breaks the one-record-one-sequence-number
      // assumption the public log relies on. Better to fail here than to publish
      // a verdict split across two sequence numbers.
      throw new Error(`HCS record is ${Buffer.byteLength(message)} bytes; keep it under 1024.`);
    }

    const response = await new TopicMessageSubmitTransaction({ topicId, message }).execute(this.client);
    const receipt = await response.getReceipt(this.client);
    const record = await response.getRecord(this.client);

    return {
      sequenceNumber: receipt.topicSequenceNumber?.toString() ?? "0",
      transactionId: response.transactionId.toString(),
      feeTinybar: record.transactionFee?.toTinybars().toString() ?? null,
    };
  }

  close(): void {
    this.client.close();
  }
}

/**
 * One-off topic creation, run from the setup script.
 *
 * The agent's key is set as the submit key so that only the agent can append to
 * its own verdict log, and no admin key is set: the topic cannot later be
 * deleted or have its keys changed, which is what makes "append-only" true
 * rather than a convention.
 */
export async function createTopics(config: Omit<HcsConfig, "verdictsTopicId" | "ledgerTopicId">): Promise<{
  verdictsTopicId: string;
  ledgerTopicId: string;
}> {
  const client = config.network === "mainnet" ? Client.forMainnet() : Client.forTestnet();
  const key = PrivateKey.fromStringED25519(config.agentPrivateKey);
  client.setOperator(config.agentAccountId, key);

  const create = async (memo: string): Promise<string> => {
    const tx = new TopicCreateTransaction().setTopicMemo(memo).setSubmitKey(key.publicKey);
    const receipt = await (await tx.execute(client)).getReceipt(client);
    const topicId = receipt.topicId;
    if (!topicId) throw new Error(`Topic creation returned no id for "${memo}".`);
    return topicId.toString();
  };

  try {
    return {
      verdictsTopicId: await create("pail:verdicts v1"),
      ledgerTopicId: await create("pail:ledger v1"),
    };
  } finally {
    client.close();
  }
}
