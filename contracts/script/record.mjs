#!/usr/bin/env node
/**
 * Turns a broadcast artefact into a deployment record the rest of the repo reads.
 *
 * Foundry writes what it actually sent, with transaction hashes and the block
 * it landed in. That file is the truth about a deploy, and this copies the
 * part of it that other people need into `deployments/<chainId>.json` - which
 * the web app and the README read, so a claim about what is deployed cannot
 * be made by editing prose.
 *
 * Usage: node contracts/script/record.mjs <chainId>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const chainId = process.argv[2];
if (!chainId) {
  console.error("usage: node contracts/script/record.mjs <chainId>");
  process.exit(1);
}

const CHAINS = {
  "295": { name: "Hedera mainnet", explorer: "https://hashscan.io/mainnet" },
  "296": { name: "Hedera testnet", explorer: "https://hashscan.io/testnet" },
  "11155111": { name: "Sepolia", explorer: "https://sepolia.etherscan.io" },
  "84532": { name: "Base Sepolia", explorer: "https://sepolia.basescan.org" },
  "31337": { name: "Anvil (local)", explorer: null },
};

const root = resolve(import.meta.dirname, "../..");
const run = JSON.parse(
  readFileSync(resolve(root, `contracts/broadcast/Deploy.s.sol/${chainId}/run-latest.json`), "utf8"),
);

const creates = run.transactions.filter((t) => t.transactionType === "CREATE");
const byName = Object.fromEntries(
  creates.map((t, i) => [
    t.contractName,
    { address: t.contractAddress, txHash: run.receipts[i]?.transactionHash ?? null },
  ]),
);

const record = {
  chainId: Number(chainId),
  network: CHAINS[chainId]?.name ?? `chain ${chainId}`,
  explorer: CHAINS[chainId]?.explorer ?? null,
  // Foundry has written this field in seconds and in milliseconds across
  // versions, so the unit is inferred rather than assumed.
  deployedAt: new Date(Number(run.timestamp) > 1e12 ? Number(run.timestamp) : Number(run.timestamp) * 1000).toISOString(),
  // The block is what anybody checking this will index from.
  block: run.receipts[0]?.blockNumber ? Number(run.receipts[0].blockNumber) : null,
  contracts: byName,
  // Deliberately not recorded: any key, and any balance. A deployment record
  // that drifts is worse than none, so this holds only what cannot change.
};

const out = resolve(root, `deployments/${chainId}.json`);
writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);
console.log(`wrote deployments/${chainId}.json`);
for (const [name, c] of Object.entries(byName)) console.log(`  ${name.padEnd(12)} ${c.address}`);
