#!/usr/bin/env node
/**
 * Create Scout Bar's consensus topics on Hedera testnet, once.
 *
 *   node scripts/hcs-topics.mjs
 *
 * Three topics, created with no admin key, so nobody - including us - can
 * change their rules or delete them later. Each has a submit key: only the
 * agent's key may publish, so a record on the topic is one the agent made.
 *
 * The operator is the agent's own Hedera account, found from its EVM address
 * through the mirror node. Reads AGENT_PK from web/.env.local. Writes the topic
 * ids to deployments/296.hcs.json.
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(root, "web/package.json"));
const { Client, PrivateKey, TopicCreateTransaction, AccountId } = require("@hashgraph/sdk");
const { privateKeyToAccount } = require("viem/accounts");

const env = Object.fromEntries(
  readFileSync(path.join(root, "web/.env.local"), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);

const out = path.join(root, "deployments/296.hcs.json");
if (existsSync(out)) {
  console.log("Topics already exist:", readFileSync(out, "utf8"));
  process.exit(0);
}

const evm = privateKeyToAccount(env.AGENT_PK).address;
const acct = await fetch(`https://testnet.mirrornode.hedera.com/api/v1/accounts/${evm}`).then((r) => r.json());
const operator = AccountId.fromString(acct.account);
const key = PrivateKey.fromStringECDSA(env.AGENT_PK.replace(/^0x/, ""));
const client = Client.forTestnet().setOperator(operator, key);

const TOPICS = {
  assess: "Scout Bar assessments: fit, projected conversions, ceiling",
  deals: "Scout Bar deals: on-chain state changes with tx ids",
  ledger: "Scout Bar ledger: fees earned at settlement",
};

const topics = {};
for (const [name, memo] of Object.entries(TOPICS)) {
  const tx = await new TopicCreateTransaction().setTopicMemo(memo).setSubmitKey(key.publicKey).execute(client);
  const receipt = await tx.getReceipt(client);
  topics[name] = { topicId: receipt.topicId.toString(), txId: tx.transactionId.toString() };
  console.log(name, topics[name].topicId);
}

writeFileSync(
  out,
  JSON.stringify(
    {
      chainId: 296,
      network: "Hedera testnet",
      explorer: "https://hashscan.io/testnet",
      operator: operator.toString(),
      adminKey: null,
      submitKey: "the agent's key",
      topics,
    },
    null,
    2,
  ) + "\n",
);
client.close();
console.log("Wrote", out);
