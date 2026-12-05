import {
  createPublicClient,
  createWalletClient,
  defineChain,
  getAddress,
  http,
  type Chain,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

/**
 * The live wiring: this process, the deployed contracts, Hedera testnet.
 *
 * Keys live in the environment and never reach the browser. That is a demo
 * convenience and not the production design, which is the whole point of the
 * product: in production the business approves from an account it controls
 * and this server holds only the agent key, which cannot move money. The two
 * are kept as separate clients here so that distinction stays visible in the
 * code rather than becoming a comment nobody reads.
 */

export const hederaTestnet: Chain = defineChain({
  id: 296,
  name: "Hedera testnet",
  nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 },
  rpcUrls: { default: { http: [process.env.HEDERA_RPC ?? "https://testnet.hashio.io/api"] } },
  blockExplorers: { default: { name: "HashScan", url: "https://hashscan.io/testnet" } },
});

const need = (name: string): string => {
  const v = process.env[name];
  if (!v || v.trim() === "") throw new Error(`${name} is not set`);
  return v.trim();
};

export const live = () => ({
  escrow: getAddress(need("PROMODEAL_ADDRESS")),
  usdc: getAddress(need("USDC_ADDRESS")),
  creator: getAddress(need("CREATOR_PAYOUT")),
});

export const configured = (): boolean => {
  try {
    live();
    need("BUSINESS_PK");
    need("AGENT_PK");
    return true;
  } catch {
    return false;
  }
};

const key = (name: string): Hex => {
  const raw = need(name).replace(/^0x/, "");
  return `0x${raw}` as Hex;
};

export const publicClient = (): PublicClient =>
  createPublicClient({ chain: hederaTestnet, transport: http() });

/** Quotes and marks delivered. Cannot move money, by the contract's own rules. */
export const agentClient = (): WalletClient =>
  createWalletClient({ chain: hederaTestnet, transport: http(), account: privateKeyToAccount(key("AGENT_PK")) });

/** Approves, and funds escrow. In production this is not this server's key. */
export const businessClient = (): WalletClient =>
  createWalletClient({ chain: hederaTestnet, transport: http(), account: privateKeyToAccount(key("BUSINESS_PK")) });

export const ESCROW_ABI = [
  { type: "function", name: "dealKey", stateMutability: "pure", inputs: [{ name: "briefId", type: "bytes32" }, { name: "handleHash", type: "bytes32" }], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "totalMinor", stateMutability: "view", inputs: [{ name: "key", type: "bytes32" }], outputs: [{ type: "uint128" }] },
  { type: "function", name: "deals", stateMutability: "view", inputs: [{ name: "", type: "bytes32" }], outputs: [
      { name: "briefId", type: "bytes32" }, { name: "handleHash", type: "bytes32" },
      { name: "creatorPayout", type: "address" }, { name: "priceMinor", type: "uint128" },
      { name: "ceilingMinor", type: "uint128" }, { name: "feeBps", type: "uint16" },
      { name: "quotedAt", type: "uint64" }, { name: "approvedAt", type: "uint64" },
      { name: "expiresAt", type: "uint64" }, { name: "deliverableHash", type: "bytes32" },
      { name: "state", type: "uint8" },
    ] },
  { type: "function", name: "quote", stateMutability: "nonpayable", inputs: [
      { name: "briefId", type: "bytes32" }, { name: "handleHash", type: "bytes32" },
      { name: "creatorPayout", type: "address" }, { name: "priceMinor", type: "uint128" },
      { name: "ceilingMinor", type: "uint128" }, { name: "feeBps", type: "uint16" },
      { name: "expiresAt", type: "uint64" },
    ], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "key", type: "bytes32" }], outputs: [] },
  { type: "function", name: "escrow", stateMutability: "nonpayable", inputs: [{ name: "key", type: "bytes32" }], outputs: [] },
  { type: "function", name: "markDelivered", stateMutability: "nonpayable", inputs: [{ name: "key", type: "bytes32" }, { name: "deliverableHash", type: "bytes32" }], outputs: [] },
  { type: "function", name: "settle", stateMutability: "nonpayable", inputs: [{ name: "key", type: "bytes32" }], outputs: [] },
  { type: "function", name: "agent", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "business", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
] as const;

export const ERC20_ABI = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "a", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ name: "o", type: "address" }, { name: "s", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "s", type: "address" }, { name: "v", type: "uint256" }], outputs: [{ type: "bool" }] },
] as const;

/** The on-chain enum, in the contract's order. */
export const STATES = ["none", "quoted", "approved", "escrowed", "delivered", "settled", "rejected", "expired", "refunded"] as const;

export const txUrl = (hash: string) => `https://hashscan.io/testnet/transaction/${hash}`;
export const addrUrl = (a: string) => `https://hashscan.io/testnet/contract/${a}`;
