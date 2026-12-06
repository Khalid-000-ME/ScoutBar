import { NextResponse } from "next/server";
import { keccak256, toHex } from "viem";
import { checkBlueskyPost } from "@/lib/agents/discover";
import { nvidiaJson } from "@/lib/llm";
import { GET as liveState, POST as live } from "../live/[action]/route";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * The delivery agent: checks the post and releases the escrow, with no one
 * pasting anything.
 *
 *   1. Look for a real post: the creator's own Bluesky feed, newer than the
 *      escrow, mentioning the product. If there is one, it is verified the same
 *      way a pasted link would be.
 *   2. Otherwise - every demo deal, since the creators were never contacted -
 *      the simulated creator agent writes the post, and the delivery is
 *      recorded on chain as simulated.
 *
 * Either way the post's hash is recorded with `markDelivered`, `settle` pays
 * the creator account, and the response carries that account's USDC balance
 * before and after, so the movement of funds is visible.
 */

const BSKY = "https://public.api.bsky.app/xrpc";

async function findRealPost(handle: string, product: string, after: number): Promise<string | null> {
  if (!handle.includes(".")) return null; // sample-pool creators have no Bluesky account
  const feed = (await fetch(`${BSKY}/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(handle.replace(/^@/, ""))}&limit=20&filter=posts_no_replies`, {
    signal: AbortSignal.timeout(12_000),
  }).then((r) => r.json())) as { feed?: { post: { uri: string; indexedAt: string; author: { handle: string } } }[] };
  for (const item of feed.feed ?? []) {
    if (Date.parse(item.post.indexedAt) < after) continue;
    const url = `https://bsky.app/profile/${item.post.author.handle}/post/${item.post.uri.split("/").pop()}`;
    const c = await checkBlueskyPost(url, handle, product, after);
    if (c.ok) return url;
  }
  return null;
}

async function step(action: "deliver" | "settle", body: Record<string, unknown>) {
  const res = await live(new Request(`http://local/api/live/${action}`, { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ action }),
  });
  const data = (await res.json()) as { hash?: string; error?: string };
  if (!res.ok || !data.hash) throw new Error(data.error ?? `${action} failed`);
  return data.hash;
}

async function state(run: string, brief: string) {
  const res = await liveState(new Request(`http://local/api/live/state?run=${encodeURIComponent(run)}&brief=${encodeURIComponent(brief)}`));
  return (await res.json()) as { creatorHas?: string; creatorAddress?: string; state?: string; priceMinor?: string };
}

export async function POST(req: Request) {
  const { run, brief, handle, product, escrowedAt, label } = (await req.json()) as {
    run: string;
    brief: string;
    handle: string;
    product: string;
    escrowedAt?: number;
    label?: string;
  };
  try {
    const before = await state(run, brief);
    if (before.state !== "escrowed") throw new Error(`The deal is ${before.state ?? "missing"}, not escrowed.`);

    let mode: "verified" | "simulated";
    let postUrl: string | undefined;
    let postText: string;
    let contentHash: `0x${string}`;

    const real = await findRealPost(handle, product, escrowedAt ?? 0).catch(() => null);
    if (real) {
      const c = await checkBlueskyPost(real, handle, product, escrowedAt);
      mode = "verified";
      postUrl = real;
      postText = c.text ?? "";
      contentHash = keccak256(toHex(`${real}\n${c.author}\n${c.text}`));
    } else {
      // No real post: the creator was simulated, so the delivery is too - and labelled so.
      const w = await nvidiaJson<{ post: string }>(
        "You are a small creator writing one short, honest sponsored post (under 240 characters) for a product you were paid to promote. Include #ad. Field: post.",
        `Product: ${product}`,
        600,
      ).catch(() => ({ post: `Trying out ${product} this week. #ad` }));
      mode = "simulated";
      postText = String(w.post).slice(0, 280);
      contentHash = keccak256(toHex(`simulated-delivery\n${handle}\n${postText}`));
    }

    const common = { run, brief, campaign: brief, label: label ?? `Agent deal · ${handle}` };
    const deliverTx = await step("deliver", { ...common, postUrl: postUrl ?? `simulated:${handle}`, postHash: contentHash });
    const settleTx = await step("settle", common);
    const after = await state(run, brief);

    return NextResponse.json({
      mode,
      postUrl,
      postText,
      contentHash,
      deliverTx,
      settleTx,
      creator: after.creatorAddress,
      creatorBefore: before.creatorHas,
      creatorAfter: after.creatorHas,
      priceMinor: before.priceMinor,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
