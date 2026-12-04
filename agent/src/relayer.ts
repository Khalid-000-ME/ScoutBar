import {
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  type Address,
  type Chain,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { CHAIN } from "@pail/shared";
import { PAIL_ESCROW_SETTLE_ABI } from "./settle.js";

/**
 * The Hedera side of settlement.
 *
 * This key is the escrow's `judge`, and it is deliberately dumb: it holds no
 * opinion about any message and does exactly one thing, which is to apply a
 * verdict that the governed Account has already authorised. It cannot originate
 * a settlement, because the settlement id it passes has to match an
 * authorisation that exists on the other chain.
 */

export const hederaTestnet: Chain = defineChain({
  id: CHAIN.hederaTestnet,
  name: "Hedera Testnet",
  nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 },
  rpcUrls: { default: { http: ["https://testnet.hashio.io/api"] } },
  blockExplorers: { default: { name: "HashScan", url: "https://hashscan.io/testnet" } },
  testnet: true,
});

export const hederaMainnet: Chain = defineChain({
  id: CHAIN.hederaMainnet,
  name: "Hedera",
  nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 },
  rpcUrls: { default: { http: ["https://mainnet.hashio.io/api"] } },
  blockExplorers: { default: { name: "HashScan", url: "https://hashscan.io/mainnet" } },
  testnet: false,
});

export interface RelayerConfig {
  network: "testnet" | "mainnet";
  rpcUrl?: string;
  escrowAddress: Address;
  relayerPrivateKey: Hex;
}

export class SettlementRelayer {
  private readonly chain;
  private readonly publicClient: PublicClient;
  private readonly wallet: WalletClient;
  private readonly account;

  constructor(private readonly config: RelayerConfig) {
    this.chain = config.network === "mainnet" ? hederaMainnet : hederaTestnet;
    const transport = http(config.rpcUrl ?? this.chain.rpcUrls.default.http[0]);
    this.account = privateKeyToAccount(config.relayerPrivateKey);
    this.publicClient = createPublicClient({ chain: this.chain, transport }) as PublicClient;
    this.wallet = createWalletClient({ account: this.account, chain: this.chain, transport });
  }

  /**
   * Apply an authorised verdict.
   *
   * @param settlementId the authorisation this settlement is acting on. It is
   * written into the escrow's `Settled` event as `govRef`, so the on-chain
   * transfer on Hedera names the governance decision on the other chain that
   * permitted it. Without that, "the agent cannot settle unreviewed" would be a
   * claim about a server rather than a fact on a ledger.
   */
  async settle(input: {
    /** The body actually judged. The chain records it; HCS carries the same hash. */
    bodyHash: Hex;
    escrowId: string;
    refund: boolean;
    reasonHash: Hex;
    settlementId: Hex;
  }): Promise<{ txHash: Hex; gasUsed: bigint }> {
    const txHash = await this.wallet.writeContract({
      address: this.config.escrowAddress,
      abi: PAIL_ESCROW_SETTLE_ABI,
      functionName: "settle",
      args: [
        BigInt(input.escrowId),
        input.refund,
        input.bodyHash,
        input.reasonHash,
        input.settlementId,
      ],
      account: this.account,
      chain: this.chain,
    });

    const receipt = await this.publicClient.waitForTransactionReceipt({ hash: txHash });
    if (receipt.status !== "success") {
      throw new Error(`settle(${input.escrowId}) reverted on chain. Tx ${txHash}`);
    }

    return { txHash, gasUsed: receipt.gasUsed };
  }

  /** Gas actually spent, converted for the ledger's `gas` cost line. */
  async gasCostMinor(gasUsed: bigint, hbarUsdPrice: number): Promise<bigint> {
    const gasPrice = await this.publicClient.getGasPrice();
    const weiSpent = gasUsed * gasPrice;
    const hbarSpent = Number(weiSpent) / 1e18;
    return BigInt(Math.round(hbarSpent * hbarUsdPrice * 1e6));
  }

  get relayerAddress(): Address {
    return this.account.address;
  }
}
