import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  http,
  keccak256,
  toHex,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import type { Verdict } from "@pail/shared";

/**
 * Settlement, in two steps, across two chains.
 *
 * The agent never settles anything directly. It asks the governed Account to
 * authorise a verdict; only if that Account lets the call through does a
 * settlement happen on Hedera.
 *
 *   step 1 (this chain)   propose to the Bloxchain Account
 *                           -> refund, or forfeit at or below the threshold:
 *                              executes under the pre-approved path
 *                           -> forfeit above the threshold: sits in the
 *                              Account's time lock until the group owner
 *                              approves or cancels it
 *                           -> anything targeting an address other than the
 *                              registry: refused by the function whitelist
 *
 *   step 2 (Hedera)       on `VerdictAuthorized`, the relayer calls
 *                         `settle(id, refund, bodyHash, reasonHash, settlementId)`
 *
 * If the owner cancels in step 1, step 2 never happens, the escrow's SLA lapses
 * and `expire()` returns the stake to the sender. The agent earns the money and
 * is structurally unable to keep it unreviewed.
 */

/** The two calls Pail makes on a Bloxchain `BasicAccount`. */
export const BLOXCHAIN_ACCOUNT_ABI = [
  {
    type: "function",
    name: "executeWithTimeLock",
    stateMutability: "nonpayable",
    inputs: [
      { name: "target", type: "address" },
      { name: "value", type: "uint256" },
      { name: "functionSelector", type: "bytes4" },
      { name: "params", type: "bytes" },
      { name: "gasLimit", type: "uint256" },
      { name: "operationType", type: "bytes32" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "approveTimeLockExecution",
    stateMutability: "nonpayable",
    inputs: [{ name: "txId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "cancelTimeLockExecution",
    stateMutability: "nonpayable",
    inputs: [{ name: "txId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "getPendingTransactions",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256[]" }],
  },
  {
    type: "function",
    name: "hasRole",
    stateMutability: "view",
    inputs: [
      { name: "role", type: "bytes32" },
      { name: "wallet", type: "address" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

export const SETTLEMENT_REGISTRY_ABI = [
  {
    type: "function",
    name: "authorizeVerdict",
    stateMutability: "nonpayable",
    inputs: [
      { name: "settlementId", type: "bytes32" },
      { name: "escrowId", type: "uint256" },
      { name: "refund", type: "bool" },
      { name: "amount", type: "uint256" },
      { name: "reasonHash", type: "bytes32" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "isAuthorized",
    stateMutability: "view",
    inputs: [{ name: "settlementId", type: "bytes32" }],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

export const PAIL_ESCROW_SETTLE_ABI = [
  {
    type: "function",
    name: "settle",
    stateMutability: "nonpayable",
    inputs: [
      { name: "id", type: "uint256" },
      { name: "refund", type: "bool" },
      { name: "bodyHash", type: "bytes32" },
      { name: "reasonHash", type: "bytes32" },
      { name: "govRef", type: "bytes32" },
    ],
    outputs: [],
  },
] as const;

export const OPERATION_TYPE_SETTLE = keccak256(toHex("PAIL_SETTLE_VERDICT"));

export interface GovernanceConfig {
  rpcUrl: string;
  /** The Bloxchain governed Account, from the per-group deployment. */
  accountAddress: Address;
  /** PailSettlementRegistry, the only target the Account may call for this. */
  registryAddress: Address;
  /** The gatekeeper agent's signer, registered as a proposer on the Account. */
  agentPrivateKey: Hex;
  /**
   * Forfeits at or below this go through immediately; above it they wait for a
   * human. Set to 2 USDC for the demo so a large stake visibly trips it.
   */
  forfeitReviewThresholdMinor: bigint;
}

export type ProposalRoute = "auto" | "held";

export interface ProposalResult {
  settlementId: Hex;
  route: ProposalRoute;
  /** Transaction that created or executed the proposal on the governed Account. */
  txHash: Hex;
}

export class SettlementProposer {
  private readonly publicClient: PublicClient;
  private readonly wallet: WalletClient;
  private readonly account;

  constructor(private readonly config: GovernanceConfig) {
    this.account = privateKeyToAccount(config.agentPrivateKey);
    this.publicClient = createPublicClient({
      chain: sepolia,
      transport: http(config.rpcUrl),
    }) as PublicClient;
    this.wallet = createWalletClient({
      account: this.account,
      chain: sepolia,
      transport: http(config.rpcUrl),
    });
  }

  /**
   * Deterministic settlement id.
   *
   * Derived from the escrow id, the verdict and the reason, so the same decision
   * always produces the same id and the registry's replay guard is meaningful.
   * This is the value that appears in the Hedera `Settled` event, on the
   * authorisation record here, and in the HCS verdict - one identifier that ties
   * all three together.
   */
  static settlementId(escrowId: string, verdict: Verdict, reasonHash: Hex): Hex {
    return keccak256(toHex(`pail:v1:${escrowId}:${verdict}:${reasonHash}`));
  }

  /**
   * Ask the governed Account to authorise a verdict.
   *
   * Refunds and small forfeits take the fast path. Large forfeits are submitted
   * into the Account's time lock, where they stay until the owner acts - which
   * is the "rejected action" the Bloxchain track asks to see, enforced on-chain
   * rather than in application code.
   */
  async propose(input: {
    escrowId: string;
    verdict: Verdict;
    amountMinor: bigint;
    reasonHash: Hex;
  }): Promise<ProposalResult> {
    const settlementId = SettlementProposer.settlementId(input.escrowId, input.verdict, input.reasonHash);

    const params = encodeFunctionData({
      abi: SETTLEMENT_REGISTRY_ABI,
      functionName: "authorizeVerdict",
      args: [
        settlementId,
        BigInt(input.escrowId),
        input.verdict === "refund",
        input.amountMinor,
        input.reasonHash,
      ],
    });

    // Returning money is always harmless, so a refund never waits on a human.
    // Only a forfeit can be worth reviewing.
    const needsReview =
      input.verdict === "forfeit" && input.amountMinor > this.config.forfeitReviewThresholdMinor;

    const txHash = await this.wallet.writeContract({
      address: this.config.accountAddress,
      abi: BLOXCHAIN_ACCOUNT_ABI,
      functionName: "executeWithTimeLock",
      args: [
        this.config.registryAddress,
        0n,
        params.slice(0, 10) as Hex,
        `0x${params.slice(10)}` as Hex,
        500_000n,
        OPERATION_TYPE_SETTLE,
      ],
      account: this.account,
      chain: sepolia,
    });

    await this.publicClient.waitForTransactionReceipt({ hash: txHash });

    return {
      settlementId,
      route: needsReview ? "held" : "auto",
      txHash,
    };
  }

  /** Whether the authorisation actually landed, before the relayer acts on it. */
  async isAuthorized(settlementId: Hex): Promise<boolean> {
    return this.publicClient.readContract({
      address: this.config.registryAddress,
      abi: SETTLEMENT_REGISTRY_ABI,
      functionName: "isAuthorized",
      args: [settlementId],
    });
  }

  /** Proposals currently sitting in the Account's time lock. Shown on /g/:name. */
  async pending(): Promise<readonly bigint[]> {
    return this.publicClient.readContract({
      address: this.config.accountAddress,
      abi: BLOXCHAIN_ACCOUNT_ABI,
      functionName: "getPendingTransactions",
    });
  }
}
