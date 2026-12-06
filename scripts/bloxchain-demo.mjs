#!/usr/bin/env node
/**
 * One allowed and two rejected actions, all enforced on chain by the business's
 * Bloxchain governed Account (Sepolia).
 *
 *   npm run blox:demo
 *
 *   allowed   the business signs the allowlisted action; the relay submits it;
 *             the Account runs it (inner status COMPLETED).
 *   rejected  the agent signs the same action itself. The agent holds no role,
 *             so the Account refuses the signer.
 *   rejected  the business signs a transfer of a token that is not allowlisted.
 *             The Account refuses the target.
 *
 * The two rejected requests are submitted as real transactions with a fixed gas
 * limit, skipping local simulation, so each refusal is a mined, reverted
 * transaction anyone can open on Etherscan - not a client-side error. Writes
 * the hashes to deployments/sepolia.bloxchain.json under `demo`.
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, decodeErrorResult, encodeFunctionData, http, keccak256, parseAbi, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { GuardController, MetaTransactionSigner, EngineBlox, TxAction, GUARD_CONTROLLER_FUNCTION_SELECTORS, readInnerOutcomes } from "@bloxchain/sdk";
import { ALL_ERROR_ABI } from "@bloxchain/sdk/abi";
import { guardControllerAbi } from "@bloxchain/sdk/abi/GuardController";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const env = Object.fromEntries(
  readFileSync(path.join(root, "web/.env.local"), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const recordPath = path.join(root, "deployments/sepolia.bloxchain.json");
const record = JSON.parse(readFileSync(recordPath, "utf8"));
const { account, token } = record;

// Circle's USDC on Sepolia: a real token, deliberately not on the Account's allowlist.
const NOT_ALLOWLISTED = "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238";

const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const pc = createPublicClient({ chain: sepolia, transport: http(RPC) });
const owner = privateKeyToAccount(env.BUSINESS_PK);
const agent = privateKeyToAccount(env.AGENT_PK);
const relay = privateKeyToAccount(env.BLOX_BROADCASTER_PK);
const relayWallet = createWalletClient({ chain: sepolia, transport: http(RPC), account: relay });
const tx = (h) => `https://sepolia.etherscan.io/tx/${h}`;

async function draft(signer, target) {
  const w = createWalletClient({ chain: sepolia, transport: http(RPC), account: signer });
  const calldata = encodeFunctionData({ abi: parseAbi(["function transfer(address to, uint256 amount) returns (bool)"]), functionName: "transfer", args: [agent.address, 1n] });
  const reader = new GuardController(pc, w, account, sepolia);
  const params = await reader.createMetaTxParams(account, GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR, TxAction.SIGN_META_REQUEST_AND_APPROVE, 3600n, 0n, signer.address);
  const unsigned = await reader.generateUnsignedMetaTransactionForNew(signer.address, target, 0n, 1_000_000n, keccak256(toHex("ERC20_TRANSFER")), EngineBlox.ERC20_TRANSFER_SELECTOR, `0x${calldata.slice(10)}`, params);
  // Raw signature over the contract digest, as the docs require (no EIP-191 prefix).
  const signature = await signer.sign({ hash: unsigned.message });
  return new MetaTransactionSigner(pc, w, account, sepolia).createSignedMetaTransactionWithSignature(unsigned, signature);
}

/** Submit as the relay with a fixed gas limit, so the Account - not the client - decides. */
async function submit(signed) {
  const data = encodeFunctionData({ abi: guardControllerAbi, functionName: "requestAndApproveExecution", args: [signed] });
  const hash = await relayWallet.sendTransaction({ to: account, data, gas: 4_000_000n });
  const receipt = await pc.waitForTransactionReceipt({ hash });
  return { hash, receipt };
}

async function reason(hash) {
  // Replay the call at the parent block and decode the Account's custom error.
  const t = await pc.getTransaction({ hash });
  let data;
  try {
    await pc.request({ method: "eth_call", params: [{ from: t.from, to: t.to, data: t.input, gas: `0x${t.gas.toString(16)}` }, `0x${(t.blockNumber - 1n).toString(16)}`] });
  } catch (e) {
    for (let c = e; c && !data; c = c.cause) data = c.data?.data ?? (typeof c.data === "string" ? c.data : undefined);
  }
  try {
    const d = decodeErrorResult({ abi: ALL_ERROR_ABI, data });
    return `${d.errorName}(${(d.args ?? []).join(", ")})`;
  } catch {
    return "reverted";
  }
}

const demo = {};

{
  const { hash, receipt } = await submit(await draft(owner, token));
  const inner = readInnerOutcomes(receipt).map((o) => o.statusName);
  demo.allowed = { what: "business-signed, allowlisted WETH transfer", tx: hash, status: receipt.status, inner };
  console.log("ALLOWED  ", receipt.status, inner.join(","), tx(hash));
}
{
  const { hash, receipt } = await submit(await draft(agent, token));
  const why = await reason(hash);
  demo.rejectedAgentSigner = { what: "the agent signs the request itself (it holds no role)", tx: hash, status: receipt.status, reason: why };
  console.log("REJECTED ", receipt.status, why, tx(hash));
}
{
  const { hash, receipt } = await submit(await draft(owner, NOT_ALLOWLISTED));
  const why = await reason(hash);
  demo.rejectedTarget = { what: "business-signed transfer of a token that is not allowlisted (Circle USDC, Sepolia)", tx: hash, status: receipt.status, reason: why };
  console.log("REJECTED ", receipt.status, why, tx(hash));
}

record.demo = { ...demo, ranAt: new Date().toISOString() };
writeFileSync(recordPath, JSON.stringify(record, null, 2) + "\n");
console.log("Wrote", recordPath);
