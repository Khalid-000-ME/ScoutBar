import { NextResponse } from "next/server";
import { keccak256, toHex } from "viem";
import { checkBlueskyPost } from "@/lib/agents/discover";

export const dynamic = "force-dynamic";

/**
 * The delivery check before money moves.
 *
 * Fetches the post from the network, checks the author is the creator the
 * deal was made with and that it mentions the product, and returns the hash
 * of exactly what was fetched. That hash is what `markDelivered` records.
 */
export async function POST(req: Request) {
  const { url, handle, product, escrowedAt } = (await req.json()) as { url: string; handle: string; product: string; escrowedAt?: number };
  try {
    const c = await checkBlueskyPost(String(url), String(handle), String(product ?? ""), typeof escrowedAt === "number" ? escrowedAt : undefined);
    const contentHash = c.ok ? keccak256(toHex(`${url}\n${c.author}\n${c.text}`)) : undefined;
    return NextResponse.json({ ...c, contentHash });
  } catch (e) {
    return NextResponse.json({ ok: false, reason: `Could not read the post: ${e instanceof Error ? e.message : String(e)}` });
  }
}
