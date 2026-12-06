import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { MIN_BAND_SAMPLES, priceBand, rosterSubname, SCOUT_KEYS } from "@scout/shared";
import { createPublicClient, createWalletClient, http, parseAbi, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { packetToBytes } from "viem/ens";
import { sepolia } from "viem/chains";
import { handleHash } from "@/lib/hcs";

/**
 * A creator's rate card on ENS.
 *
 * Every deal that settles on chain is counted against the creator's hashed
 * handle. Only once MIN_BAND_SAMPLES (three) have settled does the agent write
 * `scout:priceBand` and `scout:deliveries` to `<hash7>.roster.scoutbar.eth`,
 * on Scout Bar's own resolver on Sepolia. Below three, nothing is published:
 * a band over one deal is that creator's floor wearing a hyphen.
 *
 * And nothing is published from a deal whose other side was simulated. A band
 * is only written when ENS_PUBLISH_BANDS=1, which is meant for deals paid to a
 * payout address the creator registered themselves (`scout:payout`). In the
 * demo every negotiation is simulated and pays the demo address, so it is off.
 */

const DATA = path.join(process.cwd(), "data", "settled.json");

function ensConfig(): { resolver: `0x${string}` } | null {
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), "..", "deployments", "sepolia.ens.json"), "utf8"));
  } catch {
    return null;
  }
}

type Book = Record<string, string[]>;
const read = (): Book => (existsSync(DATA) ? (JSON.parse(readFileSync(DATA, "utf8")) as Book) : {});

/** Record a settled price; publish the band if this creator now has enough settled deals. */
export async function recordSettlement(handle: string, priceMinor: string): Promise<{ published: boolean; name?: string; band?: string; tx?: string; count: number }> {
  const h = handleHash(handle);
  const book = read();
  book[h] = [...(book[h] ?? []), priceMinor];
  mkdirSync(path.dirname(DATA), { recursive: true });
  writeFileSync(DATA, JSON.stringify(book, null, 2));

  const prices = book[h]!.map((p) => BigInt(p));
  if (process.env.ENS_PUBLISH_BANDS !== "1") return { published: false, count: prices.length };
  const band = priceBand(prices);
  const cfg = ensConfig();
  if (!band || !cfg || !process.env.AGENT_PK) return { published: false, count: prices.length };

  const name = rosterSubname(h);
  const rpc = process.env.ENS_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
  const account = privateKeyToAccount(process.env.AGENT_PK as `0x${string}`);
  const wc = createWalletClient({ chain: sepolia, transport: http(rpc), account });
  const pc = createPublicClient({ chain: sepolia, transport: http(rpc) });
  const abi = parseAbi(["function setText(bytes name, string key, string value)", "function multicall(bytes[] calls) returns (bytes[])"]);
  const { encodeFunctionData } = await import("viem");
  const dns = toHex(packetToBytes(name));
  const tx = await wc.writeContract({
    address: cfg.resolver,
    abi,
    functionName: "multicall",
    args: [[
      encodeFunctionData({ abi, functionName: "setText", args: [dns, SCOUT_KEYS.priceBand, band] }),
      encodeFunctionData({ abi, functionName: "setText", args: [dns, SCOUT_KEYS.deliveries, String(prices.length)] }),
    ]],
  });
  await pc.waitForTransactionReceipt({ hash: tx });
  return { published: true, name, band, tx, count: prices.length };
}

export { MIN_BAND_SAMPLES };
