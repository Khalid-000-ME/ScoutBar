#!/usr/bin/env node
/**
 * Associate an account with the settlement token.
 *
 * On Hedera a token is a ledger entity rather than a contract, and an account
 * cannot receive one it has not been associated with. Every party to a deal
 * therefore has to do this once: the treasury that funds escrow, the fee
 * recipient, and the creator who gets paid. The escrow contract associates
 * itself in the deploy.
 *
 * This is not a formality and it is not a mock-token problem going away: it
 * is the actual shape of holding real USDC on this chain, and a demo that
 * skipped it would fail at settlement in front of an audience.
 *
 * Usage: node contracts/script/associate.mjs <ACCOUNT_ID> <KEY_ENV_VAR>
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AccountId, Client, PrivateKey, TokenAssociateTransaction, TokenId, AccountBalanceQuery } from "@hashgraph/sdk";

const root = resolve(import.meta.dirname, "../..");
for (const line of readFileSync(resolve(root, "contracts/.env"), "utf8").split("\n")) {
  const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

const TOKEN = TokenId.fromString(process.env.USDC_TOKEN_ID ?? "0.0.429274");
const accountId = process.argv[2];
const keyVar = process.argv[3] ?? "PRIVATE_KEY";
if (!accountId) {
  console.error("usage: node contracts/script/associate.mjs <0.0.x> [KEY_ENV_VAR]");
  process.exit(1);
}

const key = PrivateKey.fromStringECDSA(process.env[keyVar].replace(/^0x/, ""));
const client = Client.forTestnet().setOperator(AccountId.fromString(accountId), key);

try {
  const tx = await new TokenAssociateTransaction()
    .setAccountId(AccountId.fromString(accountId))
    .setTokenIds([TOKEN])
    .execute(client);
  const receipt = await tx.getReceipt(client);
  console.log(`${accountId} associated with ${TOKEN}: ${receipt.status}`);
} catch (e) {
  // Already associated is the one failure that is a success.
  if (String(e).includes("TOKEN_ALREADY_ASSOCIATED_TO_ACCOUNT")) {
    console.log(`${accountId} was already associated with ${TOKEN}`);
  } else {
    console.error(String(e).split("\n")[0]);
    process.exitCode = 1;
  }
}

// The balance read is a courtesy, not the job. Testnet nodes answer BUSY
// often enough that letting it fail the script would mean re-running an
// association that already succeeded.
try {
  const bal = await new AccountBalanceQuery().setAccountId(AccountId.fromString(accountId)).execute(client);
  const held = bal.tokens?.get(TOKEN);
  console.log(`   holds ${held ? Number(held) / 1e6 : 0} USDC`);
} catch {
  console.log("   (balance unavailable - testnet node busy)");
}
client.close();
