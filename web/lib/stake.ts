import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  http,
  type Address,
  type Chain,
  type EIP1193Provider,
  type Hex,
} from "viem";

/**
 * Taking the deposit, in the sender's own browser.
 *
 * This is the part Telegram's blockchain guidelines pushed out of a Mini App: a
 * Mini App touching crypto would have to be TON-only through TON Connect, and
 * the deposit is USDC on Hedera. So it happens here, on an ordinary web page,
 * with the user's own wallet, and the bot stays an ordinary bot.
 *
 * Two transactions, which is one more than anyone wants, and there is no way
 * around it with a standard ERC-20: `approve` then `deposit`. The approval is
 * for exactly the stake rather than the unlimited amount wallets like to
 * suggest, because asking a stranger for infinite spend authority on their first
 * interaction with a group is precisely the behaviour this project exists to
 * discourage.
 */

export const hederaTestnet: Chain = defineChain({
  id: 296,
  name: "Hedera Testnet",
  nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 },
  rpcUrls: { default: { http: ["https://testnet.hashio.io/api"] } },
  blockExplorers: { default: { name: "HashScan", url: "https://hashscan.io/testnet" } },
});

export const hederaMainnet: Chain = defineChain({
  id: 295,
  name: "Hedera Mainnet",
  nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 },
  rpcUrls: { default: { http: ["https://mainnet.hashio.io/api"] } },
  blockExplorers: { default: { name: "HashScan", url: "https://hashscan.io/mainnet" } },
});

export const chainFor = (chainId: number): Chain =>
  chainId === 295 ? hederaMainnet : hederaTestnet;

const ERC20_ABI = [
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

const ESCROW_ABI = [
  {
    type: "function",
    name: "deposit",
    stateMutability: "nonpayable",
    inputs: [{ name: "recipient", type: "address" }],
    outputs: [{ name: "id", type: "uint256" }],
  },
  {
    type: "event",
    name: "Deposited",
    inputs: [
      { name: "id", type: "uint256", indexed: true },
      { name: "recipient", type: "address", indexed: true },
      { name: "sender", type: "address", indexed: true },
      { name: "asset", type: "address", indexed: false },
      { name: "amount", type: "uint256", indexed: false },
      { name: "deadline", type: "uint64", indexed: false },
    ],
  },
] as const;

export interface Quote {
  title: string;
  ensName: string;
  stakeMinor: string;
  rules: string;
  topics: string;
  slaSeconds: number;
  treasury: Address;
  chainId: number;
  usdc: Address;
  escrow: Address;
}

const provider = (): EIP1193Provider => {
  const injected = (globalThis as { ethereum?: EIP1193Provider }).ethereum;
  if (!injected) {
    throw new Error("No wallet found in this browser. Install one, then reopen this link.");
  }
  return injected;
};

/**
 * Put the wallet on the right chain, adding it if the wallet has never seen it.
 *
 * Worth doing explicitly rather than hoping: a deposit sent on whatever chain
 * happened to be selected would be real money moved to an address that means
 * nothing there.
 */
export async function ensureChain(chain: Chain): Promise<void> {
  const eth = provider();
  const hex = `0x${chain.id.toString(16)}` as Hex;
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
  } catch (error) {
    // 4902: the wallet does not know this chain yet.
    if ((error as { code?: number }).code !== 4902) throw error;
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: hex,
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: [...chain.rpcUrls.default.http],
          blockExplorerUrls: chain.blockExplorers
            ? [chain.blockExplorers.default.url]
            : undefined,
        },
      ],
    } as Parameters<EIP1193Provider["request"]>[0]);
  }
}

export async function connect(chain: Chain): Promise<Address> {
  const eth = provider();
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as Address[];
  const account = accounts[0];
  if (!account) throw new Error("The wallet returned no account.");
  await ensureChain(chain);
  return account;
}

export interface DepositResult {
  escrowId: string;
  txHash: Hex;
}

/**
 * Approve exactly the stake, then deposit.
 *
 * The deposit id comes back from the `Deposited` log rather than from a return
 * value, because a transaction's return data is not available to the caller
 * after it is mined. It is read out of the receipt the escrow itself emitted,
 * so the id the bot is told about is the id the chain assigned.
 */
export async function stake(
  quote: Quote,
  account: Address,
  onStep: (step: string) => void,
): Promise<DepositResult> {
  const chain = chainFor(quote.chainId);
  const amount = BigInt(quote.stakeMinor);

  const publicClient = createPublicClient({ chain, transport: http() });
  const walletClient = createWalletClient({ chain, account, transport: custom(provider()) });

  const balance = await publicClient.readContract({
    address: quote.usdc,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: [account],
  });
  if (balance < amount) {
    throw new Error(
      `This wallet holds less than the ${(Number(amount) / 1e6).toFixed(2)} USDC deposit.`,
    );
  }

  const allowance = await publicClient.readContract({
    address: quote.usdc,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: [account, quote.escrow],
  });

  if (allowance < amount) {
    onStep("Approving the deposit amount");
    const approveHash = await walletClient.writeContract({
      address: quote.usdc,
      abi: ERC20_ABI,
      functionName: "approve",
      // Exactly the stake. Not unlimited.
      args: [quote.escrow, amount],
      chain,
    });
    await publicClient.waitForTransactionReceipt({ hash: approveHash });
  }

  onStep("Placing the deposit");
  const txHash = await walletClient.writeContract({
    address: quote.escrow,
    abi: ESCROW_ABI,
    functionName: "deposit",
    args: [quote.treasury],
    chain,
  });

  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") {
    throw new Error("The deposit transaction reverted. Nothing has been taken.");
  }

  const logs = await publicClient.getContractEvents({
    address: quote.escrow,
    abi: ESCROW_ABI,
    eventName: "Deposited",
    blockHash: receipt.blockHash,
  });

  const mine = logs.find(
    (log) =>
      log.transactionHash === txHash &&
      log.args.sender?.toLowerCase() === account.toLowerCase(),
  );
  if (mine?.args.id === undefined) {
    throw new Error(
      "The deposit went through but its id could not be read. Do not pay again - contact the group owner with this transaction hash: " +
        txHash,
    );
  }

  return { escrowId: mine.args.id.toString(), txHash };
}
