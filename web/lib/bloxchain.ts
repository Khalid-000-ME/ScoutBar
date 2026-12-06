import { readFileSync } from "node:fs";
import path from "node:path";
import { createPublicClient, createWalletClient, encodeFunctionData, http, keccak256, parseAbi, toHex, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

/**
 * Review before settle, on the business's Bloxchain governed Account.
 *
 * Every deal approval is a governed request on the Account (Sepolia), made by
 * the one-signature path: the business signs a request-and-approve meta
 * transaction, the agent - the Account's broadcaster - submits it, and the
 * Account executes only if the signer holds the owner's permission. The action
 * the Account executes is a 1-wei WETH transfer to the agent: the on-chain
 * receipt of that approval. Only after the request reads COMPLETED does the
 * app send `approve` to the escrow on Hedera.
 *
 * The agent cannot produce this on its own: it is the broadcaster, and the
 * broadcaster role holds EXECUTE, not SIGN. A request it signed itself is
 * refused by the Account.
 */

interface BloxConfig {
  account: `0x${string}`;
  token: `0x${string}`;
  broadcaster: `0x${string}`;
}

export function bloxConfig(): BloxConfig | null {
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), "..", "deployments", "sepolia.bloxchain.json"), "utf8")) as BloxConfig;
  } catch {
    return null;
  }
}

const RPC = "https://ethereum-sepolia-rpc.publicnode.com";

/** Sign as `signerPk`, broadcast as the agent. Returns the Sepolia transaction hash once the inner request is COMPLETED. */
export async function governedApproval(signerPk: Hex = process.env.BUSINESS_PK as Hex): Promise<{ hash: Hex; account: string }> {
  const cfg = bloxConfig();
  if (!cfg || !process.env.AGENT_PK) throw new Error("Bloxchain is not set up: run scripts/bloxchain-setup.mjs");
  const sdk = await import("@bloxchain/sdk");
  const signer = privateKeyToAccount(signerPk);
  const broadcaster = privateKeyToAccount(process.env.AGENT_PK as Hex);
  const pc = createPublicClient({ chain: sepolia, transport: http(RPC) });
  const signerWallet = createWalletClient({ chain: sepolia, transport: http(RPC), account: signer });
  const bcWallet = createWalletClient({ chain: sepolia, transport: http(RPC), account: broadcaster });

  const calldata = encodeFunctionData({
    abi: parseAbi(["function transfer(address to, uint256 amount) returns (bool)"]),
    functionName: "transfer",
    args: [broadcaster.address, 1n],
  });
  const reader = new sdk.GuardController(pc, signerWallet, cfg.account, sepolia);
  const params = await reader.createMetaTxParams(
    cfg.account,
    sdk.GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
    sdk.TxAction.SIGN_META_REQUEST_AND_APPROVE,
    3600n,
    0n,
    signer.address,
  );
  const unsigned = await reader.generateUnsignedMetaTransactionForNew(
    signer.address,
    cfg.token,
    0n,
    1_000_000n,
    keccak256(toHex("ERC20_TRANSFER")),
    sdk.EngineBlox.ERC20_TRANSFER_SELECTOR,
    `0x${calldata.slice(10)}` as Hex,
    params,
  );
  const signed = await new sdk.MetaTransactionSigner(pc, signerWallet, cfg.account, sepolia).signMetaTransactionWithWallet(unsigned);
  const res = await new sdk.GuardController(pc, bcWallet, cfg.account, sepolia).requestAndApproveExecution(signed, {
    from: broadcaster.address,
    gas: 4_000_000n,
  });
  await sdk.waitForTransactionAndAssertInner(pc, res.hash);
  return { hash: res.hash, account: cfg.account };
}
