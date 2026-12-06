import { NextResponse } from "next/server";
import { keccak256, toFunctionSelector, toHex, type Hex } from "viem";
import {
  agentClient,
  businessClient,
  configured,
  ERC20_ABI,
  ESCROW_ABI,
  hederaTestnet,
  live,
  publicClient,
  STATES,
} from "@/lib/chain";
import { record } from "@/lib/runs";
import { publishDealStep } from "@/lib/hcs";
import { recordSettlement } from "@/lib/ens";
import { governedApproval } from "@/lib/bloxchain";

/**
 * The demo's one live path: five steps, five real transactions.
 *
 * Each step is signed by the role the contract requires, which is why there
 * are two wallet clients and not one. The agent signs `quote` and
 * `markDelivered`; the business signs `approve` and `escrow`; `settle` is
 * permissionless and is signed here by the agent precisely to show that it
 * can be - a creator who has delivered does not need the business's help to
 * get paid.
 *
 * Nothing here is clever. It is the same five calls the lifecycle script
 * makes, behind a button, so that what the screen says and what the chain
 * says cannot drift.
 */

export const dynamic = "force-dynamic";

/** The contract's custom errors, by selector, in words a viewer can read. */
const REASONS: Record<string, string> = Object.fromEntries(
  (
    [
      ["NotAgent()", "only the agent may do this"],
      ["NotBusiness()", "only the business may do this"],
      ["NotTreasury()", "only the treasury may do this"],
      ["DealExists()", "deal already exists"],
      ["NoDeal()", "no such deal"],
      ["WrongState(uint8,uint8)", "WrongState: not allowed in the deal's current state"],
      ["AboveCeiling(uint128,uint128)", "AboveCeiling: price is above the ceiling"],
      ["FeeTooHigh(uint16)", "fee too high"],
      ["ZeroPrice()", "price is zero"],
      ["DeadlinePassed()", "deadline passed"],
      ["NotYetExpired(uint64)", "not expired yet"],
      ["NoDeliverable()", "no deliverable"],
      ["TransferFailed()", "USDC transfer failed"],
    ] as const
  ).map(([sig, why]) => [toFunctionSelector(sig), why]),
);
export const maxDuration = 60;

const DEFAULT_BRIEF = "tinybase-dec";
const briefKey = (b?: string) => keccak256(toHex(b && b.length < 120 ? b : DEFAULT_BRIEF));

/** Each run gets its own handle, so a demo can be run twice in a row. */
function handleFor(run: string): Hex {
  return keccak256(toHex(`demo:${run}`));
}

async function readState(key: Hex) {
  const pc = publicClient();
  const { escrow, usdc, creator } = live();
  const [deal, held, paid, agentAddr, businessAddr] = await Promise.all([
    pc.readContract({ address: escrow, abi: ESCROW_ABI, functionName: "deals", args: [key] }),
    pc.readContract({ address: usdc, abi: ERC20_ABI, functionName: "balanceOf", args: [escrow] }),
    pc.readContract({ address: usdc, abi: ERC20_ABI, functionName: "balanceOf", args: [creator] }),
    pc.readContract({ address: escrow, abi: ESCROW_ABI, functionName: "agent" }),
    pc.readContract({ address: escrow, abi: ESCROW_ABI, functionName: "business" }),
  ]);
  return {
    dealKey: key,
    state: STATES[Number(deal[10])] ?? "unknown",
    priceMinor: deal[3].toString(),
    ceilingMinor: deal[4].toString(),
    escrowHolds: held.toString(),
    creatorHas: paid.toString(),
    agent: agentAddr,
    business: businessAddr,
    escrowAddress: escrow,
    creatorAddress: creator,
  };
}

export async function POST(req: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (!configured()) {
    return NextResponse.json({ error: "The server has no chain configuration. See web/.env.local." }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    run?: string;
    price?: number;
    /** The ceiling the agent computed, in dollars. The contract refuses any price above it. */
    ceiling?: number;
    /** Which campaign the deal belongs to: the chat id for an agent run. */
    brief?: string;
    /** For delivery: the post's URL, and the hash of the content that was fetched and checked. */
    postUrl?: string;
    postHash?: string;
    /** Approve through the business's Bloxchain governed Account first; the Hedera approve waits for it. */
    governed?: boolean;
    campaign?: string;
    label?: string;
    expectFail?: boolean;
  };
  const meta = { campaign: body.campaign, label: body.label };
  const at = new Date().toISOString();
  const run = typeof body.run === "string" && body.run ? body.run : "1";
  const BRIEF = briefKey(body.brief);
  const key = (await publicClient().readContract({
    address: live().escrow,
    abi: ESCROW_ABI,
    functionName: "dealKey",
    args: [BRIEF, handleFor(run)],
  })) as Hex;

  const { escrow, usdc, creator } = live();
  const pc = publicClient();

  let governedTx: string | undefined;
  let bloxmeta: string | undefined;
  try {
    let hash: Hex;

    if (action === "quote") {
      // Defaults ($1.00 under $1.50) are sized to the demo wallet. An agent deal sends its own figures.
      const price = BigInt(Math.round((body.price ?? 1) * 1e6));
      const ceiling = BigInt(Math.round((body.ceiling ?? 1.5) * 1e6));
      const block = await pc.getBlock();
      const w = agentClient();
      hash = await w.writeContract({
        address: escrow,
        abi: ESCROW_ABI,
        functionName: "quote",
        args: [BRIEF, handleFor(run), creator, price, ceiling, 1500, block.timestamp + 604800n],
        account: w.account!,
        chain: hederaTestnet,
      });
    } else if (action === "approve") {
      // Review before settle: the governed request must complete on the business's Account first.
      if (body.governed) {
        const g = await governedApproval({ dealKey: key, label: body.label ?? "Agent deal" });
        governedTx = g.hash;
        bloxmeta = g.file;
      }
      const w = businessClient();
      hash = await w.writeContract({ address: escrow, abi: ESCROW_ABI, functionName: "approve", args: [key], account: w.account!, chain: hederaTestnet });
    } else if (action === "escrow") {
      const w = businessClient();
      // The allowance is the treasury's, so it is signed by the treasury key.
      const total = await pc.readContract({ address: escrow, abi: ESCROW_ABI, functionName: "totalMinor", args: [key] });
      const allowed = await pc.readContract({ address: usdc, abi: ERC20_ABI, functionName: "allowance", args: [w.account!.address, escrow] });
      if (allowed < total) {
        const a = await w.writeContract({ address: usdc, abi: ERC20_ABI, functionName: "approve", args: [escrow, 1_000_000_000n], account: w.account!, chain: hederaTestnet });
        await pc.waitForTransactionReceipt({ hash: a });
      }
      hash = await w.writeContract({ address: escrow, abi: ESCROW_ABI, functionName: "escrow", args: [key], account: w.account!, chain: hederaTestnet });
    } else if (action === "deliver") {
      const w = agentClient();
      // A verified delivery sends the hash of the post as fetched; the demo path hashes a placeholder URL.
      const post = (body.postHash && /^0x[0-9a-fA-F]{64}$/.test(body.postHash)
        ? body.postHash
        : keccak256(toHex(body.postUrl ?? `https://x.com/selfhost_ada/status/${run}`))) as Hex;
      hash = await w.writeContract({ address: escrow, abi: ESCROW_ABI, functionName: "markDelivered", args: [key, post], account: w.account!, chain: hederaTestnet });
    } else if (action === "settle") {
      // Permissionless on purpose: anyone may push a delivered deal through.
      const w = agentClient();
      hash = await w.writeContract({ address: escrow, abi: ESCROW_ABI, functionName: "settle", args: [key], account: w.account!, chain: hederaTestnet });
    } else {
      return NextResponse.json({ error: `unknown action ${action}` }, { status: 400 });
    }

    const receipt = await pc.waitForTransactionReceipt({ hash });
    const state = await readState(key);
    // Agent deals go on the deals topic, step by step, with the transaction that made each step.
    if (receipt.status === "success" && body.brief && run.includes(":@")) {
      publishDealStep({
        action: action as "quote",
        dealKey: key,
        briefId: body.brief,
        handle: run.slice(run.indexOf(":@") + 1),
        priceMinor: state.priceMinor,
        ceilingMinor: state.ceilingMinor,
        deliverableHash: action === "deliver" && body.postHash ? (body.postHash as Hex) : undefined,
        txHash: hash,
      });
      // A settled deal counts toward the creator's public price band on ENS (published at three).
      if (action === "settle") {
        void recordSettlement(run.slice(run.indexOf(":@") + 1), state.priceMinor).catch((e) => console.warn("ens:", e instanceof Error ? e.message : e));
      }
    }
    record(run, meta, { action, at, hash, status: receipt.status, state: state.state, expectFail: body.expectFail }, state);
    return NextResponse.json({ hash, status: receipt.status, state, ...(governedTx ? { governedTx, bloxmeta } : {}) });
  } catch (e) {
    // The revert reason is the interesting part, and it is what a viewer
    // should see when they press a button the contract refuses.
    const msg = e instanceof Error ? e.message : String(e);
    const selector = /signature:\s*\n?\s*(0x[0-9a-fA-F]{8})/.exec(msg)?.[1]?.toLowerCase();
    const short =
      (selector && REASONS[selector]) ??
      /reverted with the following reason:\s*\n?(.+)/.exec(msg)?.[1] ??
      msg.split("\n")[0];
    const error = short?.trim() ?? "reverted";
    record(run, meta, { action, at, error, expectFail: body.expectFail });
    return NextResponse.json({ error }, { status: 400 });
  }
}

export async function GET(req: Request) {
  if (!configured()) return NextResponse.json({ configured: false });
  const sp = new URL(req.url).searchParams;
  const run = sp.get("run") ?? "1";
  const key = (await publicClient().readContract({
    address: live().escrow,
    abi: ESCROW_ABI,
    functionName: "dealKey",
    args: [briefKey(sp.get("brief") ?? undefined), handleFor(run)],
  })) as Hex;
  return NextResponse.json({ configured: true, ...(await readState(key)) });
}
