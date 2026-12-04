import { createWalletClient, http, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { AGENT_WRITABLE_KEYS, PAIL_KEYS, type Verdict } from "@pail/shared";

/**
 * Self-regulation.
 *
 * After every verdict the agent recomputes its own refund rate over a rolling
 * window and publishes it to ENS. If the rate falls below a floor it raises its
 * own bar, forfeiting only on the strongest codes and only at high confidence.
 *
 * This is not generosity. A gatekeeper that keeps too much destroys the
 * reachability its group is selling, so restraint is the agent acting in its own
 * interest - and because the rate is published at a record anybody can resolve,
 * the restraint is checkable rather than asserted.
 *
 * The key doing this write is delegated to exactly one record. It cannot touch
 * the price, the topics, the SLA or the rules, which all stay with the name's
 * owner. The delegation is what turns "the agent only publishes its refund rate"
 * from a description of the code into a property of the name.
 */

export const ENS_PUBLIC_RESOLVER_ABI = [
  {
    type: "function",
    name: "setText",
    stateMutability: "nonpayable",
    inputs: [
      { name: "node", type: "bytes32" },
      { name: "key", type: "string" },
      { name: "value", type: "string" },
    ],
    outputs: [],
  },
] as const;

export const DEFAULT_REFUND_FLOOR = 0.55;
export const DEFAULT_WINDOW = 50;

export interface SelfRegulationConfig {
  rpcUrl: string;
  resolverAddress: Address;
  /** namehash of the name whose refund rate this agent may write. */
  node: Hex;
  agentPrivateKey: Hex;
  window?: number;
  refundFloor?: number;
}

export class SelfRegulator {
  private readonly recent: Verdict[] = [];
  private readonly window: number;
  private readonly floor: number;

  constructor(private readonly config: SelfRegulationConfig) {
    this.window = config.window ?? DEFAULT_WINDOW;
    this.floor = config.refundFloor ?? DEFAULT_REFUND_FLOOR;
  }

  /** Seed the window from history on startup, so a restart is not a reset. */
  seed(verdicts: readonly Verdict[]): void {
    this.recent.length = 0;
    this.recent.push(...verdicts.slice(-this.window));
  }

  record(verdict: Verdict): void {
    this.recent.push(verdict);
    if (this.recent.length > this.window) this.recent.shift();
  }

  get refundRate(): number | null {
    if (this.recent.length === 0) return null;
    const refunds = this.recent.filter((verdict) => verdict === "refund").length;
    return refunds / this.recent.length;
  }

  /**
   * Whether the agent should currently hold itself to the raised bar.
   *
   * Only once the window is full: judging the first handful of messages
   * strictly because two of three were spam would make the gate erratic exactly
   * when a new group is deciding whether to trust it.
   */
  get strictMode(): boolean {
    const rate = this.refundRate;
    if (rate === null || this.recent.length < this.window) return false;
    return rate < this.floor;
  }

  /**
   * Publish the rate.
   *
   * Writes only `pail:refundrate`, and asserts that before sending: a bug that
   * pointed this at the price record would be a bug that silently changed what
   * strangers are charged.
   */
  async publish(): Promise<Hex | null> {
    const rate = this.refundRate;
    if (rate === null) return null;

    const key = PAIL_KEYS.refundRate;
    if (!AGENT_WRITABLE_KEYS.includes(key)) {
      throw new Error(`The agent key is not delegated to write ${key}.`);
    }

    const account = privateKeyToAccount(this.config.agentPrivateKey);
    const wallet = createWalletClient({
      account,
      chain: sepolia,
      transport: http(this.config.rpcUrl),
    });

    return wallet.writeContract({
      address: this.config.resolverAddress,
      abi: ENS_PUBLIC_RESOLVER_ABI,
      functionName: "setText",
      args: [this.config.node, key, rate.toFixed(4)],
      account,
      chain: sepolia,
    });
  }
}
