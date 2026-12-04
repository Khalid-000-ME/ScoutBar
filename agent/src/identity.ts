import { createWalletClient, createPublicClient, http, type Address, type Hex, type PublicClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { caip10 } from "@pail/shared";

/**
 * On-chain agent identity.
 *
 * Two registrations, for two different questions a counterparty might ask.
 *
 *   ERC-8004  - "is this agent a registered entity with a resolvable record?"
 *               Linked from the ENS name, so the name is the entry point.
 *   ENSIP-28  - "does this name really control that Hedera account?"
 *               Answered by a signature *from the account*, not by the name
 *               asserting it. A name can claim any address; only the address can
 *               agree to be claimed.
 *
 * The second is the one that matters architecturally. ENS lives on Sepolia and
 * the escrow lives on Hedera, and nothing reads across. What binds them is this
 * consent signature, which the UI verifies before it shows the two as linked.
 */

export const ERC8004_REGISTRY_ABI = [
  {
    type: "function",
    name: "register",
    stateMutability: "nonpayable",
    inputs: [
      { name: "agentDomain", type: "string" },
      { name: "agentAddress", type: "address" },
    ],
    outputs: [{ name: "agentId", type: "uint256" }],
  },
  {
    type: "function",
    name: "resolveByAddress",
    stateMutability: "view",
    inputs: [{ name: "agentAddress", type: "address" }],
    outputs: [
      { name: "agentId", type: "uint256" },
      { name: "agentDomain", type: "string" },
    ],
  },
] as const;

export interface IdentityConfig {
  rpcUrl: string;
  registryAddress: Address;
  agentPrivateKey: Hex;
}

/** Register the gatekeeper so the ENS name can point at a registry entry. */
export async function registerAgent(
  config: IdentityConfig,
  agentDomain: string,
): Promise<{ txHash: Hex; agentAddress: Address }> {
  const account = privateKeyToAccount(config.agentPrivateKey);
  const wallet = createWalletClient({ account, chain: sepolia, transport: http(config.rpcUrl) });

  const txHash = await wallet.writeContract({
    address: config.registryAddress,
    abi: ERC8004_REGISTRY_ABI,
    functionName: "register",
    args: [agentDomain, account.address],
    account,
    chain: sepolia,
  });

  return { txHash, agentAddress: account.address };
}

export async function resolveAgentId(
  config: Omit<IdentityConfig, "agentPrivateKey">,
  agentAddress: Address,
): Promise<{ agentId: string; agentDomain: string }> {
  const client = createPublicClient({ chain: sepolia, transport: http(config.rpcUrl) }) as PublicClient;
  const [agentId, agentDomain] = await client.readContract({
    address: config.registryAddress,
    abi: ERC8004_REGISTRY_ABI,
    functionName: "resolveByAddress",
    args: [agentAddress],
  });
  return { agentId: agentId.toString(), agentDomain };
}

/**
 * The message an operated account signs to consent to being listed.
 *
 * Deterministic and explicit about what is being agreed to, so that the
 * signature is meaningful on its own rather than only in the context of the
 * code that produced it.
 */
export function consentMessage(input: { ensName: string; chainId: number; address: string }): string {
  return [
    "Pail account consent (ENSIP-28)",
    `name: ${input.ensName}`,
    `account: ${caip10(input.chainId, input.address)}`,
    "I consent to this account being listed as operated by the name above.",
  ].join("\n");
}

export interface ConsentedAccount {
  /** CAIP-10. */
  account: string;
  signature: Hex;
  label: string;
}

/** Produce the consent signature from the operated account's own key. */
export async function signConsent(input: {
  ensName: string;
  chainId: number;
  accountPrivateKey: Hex;
  label: string;
}): Promise<ConsentedAccount> {
  const account = privateKeyToAccount(input.accountPrivateKey);
  const message = consentMessage({
    ensName: input.ensName,
    chainId: input.chainId,
    address: account.address,
  });
  const signature = await account.signMessage({ message });
  return {
    account: caip10(input.chainId, account.address),
    signature,
    label: input.label,
  };
}
