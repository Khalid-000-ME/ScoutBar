/**
 * Chain + explorer registry.
 *
 * Never hardcode an explorer at a call site: a judge who cannot click a hash
 * assumes the hash is invented, and a link pointing at the wrong chain is worse
 * than no link. Everything resolves through here, keyed by chain id.
 */

export const CHAIN = {
  hederaMainnet: 295,
  hederaTestnet: 296,
  ethereum: 1,
  sepolia: 11155111,
} as const;

export type ChainId = (typeof CHAIN)[keyof typeof CHAIN];

interface ChainInfo {
  readonly id: number;
  readonly label: string;
  readonly explorer: string;
  readonly txPath: (hash: string) => string;
  readonly addressPath: (address: string) => string;
  readonly testnet: boolean;
}

/**
 * HashScan paths differ from Etherscan's: contract calls made over the JSON-RPC
 * relay are addressed by their Hedera transaction id, and EVM addresses live
 * under /contract rather than /address.
 */
const hashscan = (net: "mainnet" | "testnet"): Pick<ChainInfo, "explorer" | "txPath" | "addressPath"> => ({
  explorer: `https://hashscan.io/${net}`,
  txPath: (hash) => `https://hashscan.io/${net}/transaction/${hash}`,
  addressPath: (address) => `https://hashscan.io/${net}/contract/${address}`,
});

const etherscan = (base: string): Pick<ChainInfo, "explorer" | "txPath" | "addressPath"> => ({
  explorer: base,
  txPath: (hash) => `${base}/tx/${hash}`,
  addressPath: (address) => `${base}/address/${address}`,
});

export const CHAINS: Record<number, ChainInfo> = {
  [CHAIN.hederaMainnet]: { id: CHAIN.hederaMainnet, label: "Hedera", testnet: false, ...hashscan("mainnet") },
  [CHAIN.hederaTestnet]: { id: CHAIN.hederaTestnet, label: "Hedera testnet", testnet: true, ...hashscan("testnet") },
  [CHAIN.ethereum]: { id: CHAIN.ethereum, label: "Ethereum", testnet: false, ...etherscan("https://etherscan.io") },
  [CHAIN.sepolia]: { id: CHAIN.sepolia, label: "Sepolia", testnet: true, ...etherscan("https://sepolia.etherscan.io") },
};

export function chainInfo(chainId: number): ChainInfo {
  const info = CHAINS[chainId];
  if (!info) throw new Error(`Unknown chain id ${chainId}. Add it to CHAINS before linking to it.`);
  return info;
}

export const txUrl = (chainId: number, hash: string): string => chainInfo(chainId).txPath(hash);
export const addressUrl = (chainId: number, address: string): string => chainInfo(chainId).addressPath(address);

/** HCS topics are addressed by id, not by EVM address. */
export const topicUrl = (chainId: number, topicId: string): string =>
  `${chainInfo(chainId).explorer}/topic/${topicId}`;

/** Shorten a hash or address for display. Always render these as a link. */
export function truncate(value: string, lead = 6, tail = 4): string {
  if (value.length <= lead + tail + 2) return value;
  return `${value.slice(0, lead)}…${value.slice(-tail)}`;
}
