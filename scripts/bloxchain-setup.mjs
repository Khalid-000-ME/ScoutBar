#!/usr/bin/env node
/**
 * The business's Bloxchain governed Account on Sepolia, set up once.
 *
 *   node scripts/bloxchain-setup.mjs
 *
 * Follows Bloxchain's "first governed action" guide (SDK 2.0.2, contracts 2.0.0,
 * catalog createx-v1.1.0):
 *
 *   1. mint a BasicAccount: owner = the business key, broadcaster = a dedicated
 *      relay key, recovery = a third key - both generated here and kept in
 *      web/.env.local. The agent holds no key on the Account at all;
 *   2. allowlist WETH for transfer(address,uint256);
 *   3. grant the owner SIGN_META_REQUEST_AND_APPROVE and the broadcaster
 *      EXECUTE_META_REQUEST_AND_APPROVE on that function;
 *   4. fund the Account with a little WETH.
 *
 * After this, every deal approval is a one-signature governed request: the agent
 * drafts it, the business signs it, the relay broadcasts it, the Account
 * executes it. The agent has no role, so nothing it signs can run. Writes
 * deployments/sepolia.bloxchain.json.
 */

import { readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, parseAbi, keccak256, toHex, encodeFunctionData, parseEther } from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { sepolia } from "viem/chains";
import official from "@bloxchain/contracts/official-deployed-addresses.json" with { type: "json" };
import {
  BasicFactory,
  GuardController,
  RuntimeRBAC,
  MetaTransactionSigner,
  EngineBlox,
  TxAction,
  GuardConfigActionType,
  RoleConfigActionType,
  GUARD_CONTROLLER_FUNCTION_SELECTORS,
  RUNTIME_RBAC_FUNCTION_SELECTORS,
  GAS_ENVELOPE,
  resolveOfficialNetwork,
  assertNetworkIsOfficial,
  getOfficialBasicMint,
  getOfficialAddress,
  basicFactorySendGasLimit,
  assertOwnedAccount,
  guardConfigBatchExecutionParams,
  encodeAddTargetToWhitelist,
  roleConfigBatchExecutionParams,
  encodeAddFunctionToRole,
  createBitmapFromActions,
  getBitValue,
  waitForTransactionAndAssertInner,
} from "@bloxchain/sdk";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ENV = path.join(root, "web/.env.local");
const readEnv = () =>
  Object.fromEntries(
    readFileSync(ENV, "utf8")
      .split("\n")
      .filter((l) => l.includes("=") && !l.startsWith("#"))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  );
let env = readEnv();
for (const k of ["BLOX_RECOVERY_PK", "BLOX_BROADCASTER_PK"]) {
  if (!env[k]) {
    appendFileSync(ENV, `\n${k}=${generatePrivateKey()}\n`);
    env = readEnv();
    console.log(`generated ${k} into web/.env.local`);
  }
}

export const WETH = "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14";
const out = path.join(root, "deployments/sepolia.bloxchain.json");
const state = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { txs: {} };
const save = () => writeFileSync(out, JSON.stringify(state, null, 2) + "\n");

const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
// GAS_ENVELOPE's batch values ran out of gas on Sepolia (970k used of 1M); give each batch headroom.
const GAS = { guardConfigBatch: GAS_ENVELOPE.guardConfigBatch * 4n, roleConfigBatch: GAS_ENVELOPE.roleConfigBatch * 3n };
const owner = privateKeyToAccount(env.BUSINESS_PK);
const broadcaster = privateKeyToAccount(env.BLOX_BROADCASTER_PK);
// The agent's wallet only pays the one-off setup gas; it is given no role on the Account.
const funder = privateKeyToAccount(env.AGENT_PK);
const recovery = privateKeyToAccount(env.BLOX_RECOVERY_PK);
const pc = createPublicClient({ chain: sepolia, transport: http(RPC) });
const ownerWallet = createWalletClient({ chain: sepolia, transport: http(RPC), account: owner });
const bcWallet = createWalletClient({ chain: sepolia, transport: http(RPC), account: broadcaster });
const fundWallet = createWalletClient({ chain: sepolia, transport: http(RPC), account: funder });

const network = resolveOfficialNetwork(official, sepolia.id);
assertNetworkIsOfficial(network);

// The owner sends the mint itself, and the relay pays to broadcast: both need a little Sepolia ETH.
for (const [who, a] of [["Owner", owner], ["Broadcaster", broadcaster]]) {
  if ((await pc.getBalance({ address: a.address })) < parseEther("0.002")) {
    const h = await fundWallet.sendTransaction({ to: a.address, value: parseEther("0.01") });
    await pc.waitForTransactionReceipt({ hash: h });
    state.txs[`fund${who}`] = h;
    console.log("funded", who, h);
  }
}

if (!state.account) {
  const { factory: factoryAddress } = getOfficialBasicMint(network);
  const factory = new BasicFactory(pc, ownerWallet, factoryAddress, sepolia, basicFactorySendGasLimit(network));
  const mint = await factory.cloneBlox(
    { initialOwner: owner.address, broadcaster: broadcaster.address, recovery: recovery.address, timeLockPeriodSec: 86_400n },
    { from: owner.address },
  );
  const receipt = await mint.wait();
  state.account = factory.cloneAddressFromReceipt(receipt);
  state.txs.mint = receipt.transactionHash;
  save();
  console.log("account", state.account, receipt.transactionHash);
}
const account = state.account;
await assertOwnedAccount(pc, account, owner.address);

async function signAsOwner({ handlerSelector, operationType, target, executionSelector, executionParams, gasLimit }) {
  const reader = new GuardController(pc, ownerWallet, account, sepolia);
  const metaTxParams = await reader.createMetaTxParams(account, handlerSelector, TxAction.SIGN_META_REQUEST_AND_APPROVE, 3600n, 0n, owner.address);
  const unsigned = await reader.generateUnsignedMetaTransactionForNew(owner.address, target, 0n, gasLimit, operationType, executionSelector, executionParams, metaTxParams);
  const signer = new MetaTransactionSigner(pc, ownerWallet, account, sepolia);
  return signer.signMetaTransactionWithWallet(unsigned);
}

if (!state.txs.whitelist) {
  const guardDefs = getOfficialAddress(network, "GuardControllerDefinitions");
  const params = await guardConfigBatchExecutionParams(pc, guardDefs, [
    { actionType: GuardConfigActionType.ADD_TARGET_TO_WHITELIST, data: await encodeAddTargetToWhitelist(pc, guardDefs, EngineBlox.ERC20_TRANSFER_SELECTOR, WETH) },
  ]);
  const signed = await signAsOwner({
    handlerSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_META_SELECTOR,
    operationType: keccak256(toHex("CONTROLLER_CONFIG_BATCH")),
    target: account,
    executionSelector: GUARD_CONTROLLER_FUNCTION_SELECTORS.GUARD_CONFIG_BATCH_EXECUTE_SELECTOR,
    executionParams: params,
    gasLimit: GAS.guardConfigBatch,
  });
  const res = await new GuardController(pc, bcWallet, account, sepolia).guardConfigBatchRequestAndApprove(signed, { from: broadcaster.address, gas: GAS.guardConfigBatch + 500_000n });
  await waitForTransactionAndAssertInner(pc, res.hash);
  state.txs.whitelist = res.hash;
  save();
  console.log("allowlisted WETH", res.hash);
}

if (!state.txs.roles) {
  const rbacDefs = getOfficialAddress(network, "RuntimeRBACDefinitions");
  const grant = async (roleHash, action) => ({
    actionType: RoleConfigActionType.ADD_FUNCTION_TO_ROLE,
    data: await encodeAddFunctionToRole(pc, rbacDefs, roleHash, {
      functionSelector: EngineBlox.ERC20_TRANSFER_SELECTOR,
      grantedActionsBitmap: getBitValue(createBitmapFromActions([action])),
      handlerForSelectors: [GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR],
    }),
  });
  const params = await roleConfigBatchExecutionParams(pc, rbacDefs, [
    await grant(EngineBlox.OWNER_ROLE, TxAction.SIGN_META_REQUEST_AND_APPROVE),
    await grant(EngineBlox.BROADCASTER_ROLE, TxAction.EXECUTE_META_REQUEST_AND_APPROVE),
  ]);
  const signed = await signAsOwner({
    handlerSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_META_SELECTOR,
    operationType: keccak256(toHex("ROLE_CONFIG_BATCH")),
    target: account,
    executionSelector: RUNTIME_RBAC_FUNCTION_SELECTORS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR,
    executionParams: params,
    gasLimit: GAS.roleConfigBatch,
  });
  const res = await new RuntimeRBAC(pc, bcWallet, account, sepolia).roleConfigBatchRequestAndApprove(signed, { from: broadcaster.address, gas: GAS.roleConfigBatch + 500_000n });
  await waitForTransactionAndAssertInner(pc, res.hash);
  state.txs.roles = res.hash;
  save();
  console.log("granted roles", res.hash);
}

// Fund the Account with WETH: wrap a little of the agent's Sepolia ETH and send it in.
const wethAbi = parseAbi(["function deposit() payable", "function transfer(address to, uint256 amount) returns (bool)", "function balanceOf(address) view returns (uint256)"]);
if ((await pc.readContract({ address: WETH, abi: wethAbi, functionName: "balanceOf", args: [account] })) < 1000n) {
  const d = await fundWallet.writeContract({ address: WETH, abi: wethAbi, functionName: "deposit", value: 100_000_000_000n });
  await pc.waitForTransactionReceipt({ hash: d });
  const t = await fundWallet.writeContract({ address: WETH, abi: wethAbi, functionName: "transfer", args: [account, 100_000_000_000n] });
  await pc.waitForTransactionReceipt({ hash: t });
  state.txs.fundAccount = t;
  console.log("funded account with WETH", t);
}

Object.assign(state, {
  chainId: 11155111,
  network: "Sepolia",
  explorer: "https://sepolia.etherscan.io",
  sdk: "@bloxchain/sdk 2.0.2, @bloxchain/contracts 2.0.0, catalog createx-v1.1.0",
  owner: owner.address,
  broadcaster: broadcaster.address,
  agent: { address: funder.address, role: "none: drafts requests only" },
  recovery: recovery.address,
  timeLockPeriodSec: 86400,
  token: WETH,
});
save();
console.log("Wrote", out);
