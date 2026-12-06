import { NextResponse } from "next/server";
import { businessClient, configured, ERC20_ABI, live, publicClient } from "@/lib/chain";

export const dynamic = "force-dynamic";

/** The business wallet's USDC on Hedera testnet, so the slate can say what it can afford. */
export async function GET() {
  if (!configured()) return NextResponse.json({ configured: false });
  const { usdc } = live();
  const address = businessClient().account!.address;
  const bal = await publicClient().readContract({ address: usdc, abi: ERC20_ABI, functionName: "balanceOf", args: [address] });
  return NextResponse.json({ configured: true, address, usdcMinor: bal.toString() });
}
