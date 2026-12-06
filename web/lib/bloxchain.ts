import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createPublicClient, createWalletClient, encodeFunctionData, http, keccak256, parseAbi, toHex, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

/**
 * Review before settle, on the business's Bloxchain governed Account (Sepolia).
 *
 * Three actors, and the agent holds no key on the Account:
 *
 *   - the agent drafts the request: which action, on which allowlisted target;
 *   - the business (the Account's owner) signs it;
 *   - a dedicated relay (the Account's broadcaster) submits it and pays gas.
 *
 * The signed request is also written out as a portable `.bloxmeta.json`, the
 * format bloxchain.app imports under Approvals -> Import signed file, so the
 * same approval can be checked and broadcast by a person instead of the relay.
 *
 * The action the Account executes is a 1-wei WETH transfer to the agent's
 * address: the on-chain receipt of the approval. Only after it reads
 * COMPLETED does the app send `approve` to the escrow on Hedera.
 */

interface BloxConfig {
  account: `0x${string}`;
  token: `0x${string}`;
}

export function bloxConfig(): BloxConfig | null {
  try {
    const c = JSON.parse(readFileSync(path.join(process.cwd(), "..", "deployments", "sepolia.bloxchain.json"), "utf8"));
    return c.account ? (c as BloxConfig) : null;
  } catch {
    return null;
  }
}

const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const OUT = path.join(process.cwd(), "data", "bloxmeta");

/** Every bigint as a decimal string, as the portable format requires. */
const plain = (v: unknown): unknown =>
  typeof v === "bigint" ? v.toString() : Array.isArray(v) ? v.map(plain) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v;

export interface GovernedApproval {
  hash: Hex;
  account: string;
  file: string;
}

export async function governedApproval(deal: { dealKey: string; label: string }): Promise<GovernedApproval> {
  const cfg = bloxConfig();
  const ownerPk = process.env.BUSINESS_PK as Hex | undefined;
  const relayPk = process.env.BLOX_BROADCASTER_PK as Hex | undefined;
  if (!cfg || !ownerPk || !relayPk || !process.env.AGENT_PK) throw new Error("Bloxchain is not set up: run scripts/bloxchain-setup.mjs");
  const sdk = await import("@bloxchain/sdk");

  const owner = privateKeyToAccount(ownerPk);
  const relay = privateKeyToAccount(relayPk);
  const agentAddress = privateKeyToAccount(process.env.AGENT_PK as Hex).address;
  const pc = createPublicClient({ chain: sepolia, transport: http(RPC) });
  const ownerWallet = createWalletClient({ chain: sepolia, transport: http(RPC), account: owner });
  const relayWallet = createWalletClient({ chain: sepolia, transport: http(RPC), account: relay });

  // 1. The agent's draft: the one allowlisted action, built against the owner as requester.
  const calldata = encodeFunctionData({
    abi: parseAbi(["function transfer(address to, uint256 amount) returns (bool)"]),
    functionName: "transfer",
    args: [agentAddress, 1n],
  });
  const reader = new sdk.GuardController(pc, ownerWallet, cfg.account, sepolia);
  const params = await reader.createMetaTxParams(
    cfg.account,
    sdk.GUARD_CONTROLLER_FUNCTION_SELECTORS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR,
    sdk.TxAction.SIGN_META_REQUEST_AND_APPROVE,
    3600n,
    0n,
    owner.address,
  );
  const unsigned = await reader.generateUnsignedMetaTransactionForNew(
    owner.address,
    cfg.token,
    0n,
    1_000_000n,
    keccak256(toHex("ERC20_TRANSFER")),
    sdk.EngineBlox.ERC20_TRANSFER_SELECTOR,
    `0x${calldata.slice(10)}` as Hex,
    params,
  );

  // 2. The business signs.
  const signed = await new sdk.MetaTransactionSigner(pc, ownerWallet, cfg.account, sepolia).signMetaTransactionWithWallet(unsigned);

  // 3. The portable file, so a person could import and broadcast it in bloxchain.app instead.
  const p = plain(signed) as { params?: { deadline?: string }; txRecord?: { txId?: string } };
  const file = {
    format: "bloxchain/portable-signed-meta-tx",
    version: 1,
    exportedAt: new Date().toISOString(),
    presentation: {
      title: `Approve deal ${deal.dealKey.slice(0, 10)}`,
      summary: `${deal.label}. Drafted by the Scout Bar agent, signed by the business. Approval receipt: 1 wei WETH to the agent.`,
      operationName: "ERC20_TRANSFER",
      workflowPath: "Request and approve (one signature)",
      signerRole: "Owner",
    },
    context: {
      chainId: sepolia.id,
      verifyingContract: cfg.account,
      signer: owner.address,
      txId: p.txRecord?.txId ?? "0",
      deadline: p.params?.deadline ?? null,
    },
    payload: p,
  };
  mkdirSync(OUT, { recursive: true });
  const name = `${deal.dealKey.slice(2, 18)}.bloxmeta.json`;
  writeFileSync(path.join(OUT, name), JSON.stringify(file, null, 2));

  // 4. The relay broadcasts; the Account checks the signer's permission and runs it.
  const res = await new sdk.GuardController(pc, relayWallet, cfg.account, sepolia).requestAndApproveExecution(signed, {
    from: relay.address,
    gas: 4_000_000n,
  });
  await sdk.waitForTransactionAndAssertInner(pc, res.hash);
  return { hash: res.hash, account: cfg.account, file: name };
}

export function readBloxmeta(name: string): string | null {
  if (!/^[0-9a-f]{16}\.bloxmeta\.json$/.test(name)) return null;
  try {
    return readFileSync(path.join(OUT, name), "utf8");
  } catch {
    return null;
  }
}
