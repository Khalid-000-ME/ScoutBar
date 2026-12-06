import type { Candidate } from "./pool";

/**
 * Live discovery on Bluesky, through its public AppView. No key needed.
 *
 * Search finds accounts by keyword; each one's profile gives the follower
 * count and its recent posts give the text the Scout reads. "Reach" here is
 * observed engagement - likes, reposts and replies per follower on recent
 * posts - which is the closest public signal to how many followers a post
 * actually reaches.
 */

const API = "https://public.api.bsky.app/xrpc";

async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${API}/${path}`, { signal: AbortSignal.timeout(12_000), headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`bluesky ${r.status}`);
  return (await r.json()) as T;
}

interface Actor {
  did: string;
  handle: string;
  displayName?: string;
  description?: string;
}
interface Profile extends Actor {
  followersCount?: number;
  postsCount?: number;
}
interface FeedItem {
  post: { record: { text?: string }; likeCount?: number; repostCount?: number; replyCount?: number; author: { did: string } };
  reason?: unknown;
}

export interface Discovered extends Candidate {
  engagementRate: number;
  bio: string;
}

/** Small creators only: big enough to have an audience, small enough to be priced fairly. */
const MIN_FOLLOWERS = 150;
const MAX_FOLLOWERS = 60_000;
/** Viewers per interaction: an assumption, stated wherever the estimate is shown. */
export const REACH_PER_INTERACTION = 10;

export async function discoverBluesky(terms: string[], limit = 8): Promise<Discovered[]> {
  const seen = new Map<string, Actor>();
  // "creators" and "influencers" match artists and streamers, not topics; keep the topic word only.
  const clean = [...new Set(terms.map((t) => t.toLowerCase().replace(/\b(creators?|influencers?|experts?|community)\b/g, "").trim()).filter(Boolean))];
  for (const t of clean.slice(0, 4)) {
    try {
      const r = await get<{ actors: Actor[] }>(`app.bsky.actor.searchActors?q=${encodeURIComponent(t)}&limit=25`);
      // Only accounts that say the topic themselves, in their bio, name or handle.
      const on = (a: Actor) => `${a.description ?? ""} ${a.displayName ?? ""} ${a.handle}`.toLowerCase().includes(t);
      for (const a of r.actors) if (on(a) && !seen.has(a.did)) seen.set(a.did, a);
    } catch {
      /* one failed term does not end discovery */
    }
  }

  const found = await Promise.all(
    [...seen.values()].slice(0, 30).map(async (a): Promise<Discovered | null> => {
      try {
        const [p, f] = await Promise.all([
          get<Profile>(`app.bsky.actor.getProfile?actor=${encodeURIComponent(a.did)}`),
          get<{ feed: FeedItem[] }>(`app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(a.did)}&limit=12&filter=posts_no_replies`),
        ]);
        const followers = p.followersCount ?? 0;
        if (followers < MIN_FOLLOWERS || followers > MAX_FOLLOWERS) return null;
        const own = f.feed.filter((i) => !i.reason && i.post.author.did === a.did && i.post.record.text);
        if (own.length < 3) return null;
        const eng = own.reduce((s, i) => s + (i.post.likeCount ?? 0) + (i.post.repostCount ?? 0) + (i.post.replyCount ?? 0), 0) / own.length;
        const engagementRate = Math.min(1, eng / followers);
        if (p.handle === "handle.invalid" || p.handle.endsWith(".brid.gy")) return null;
        return {
          handle: `@${p.handle}`,
          surface: "bluesky",
          followers,
          // Bluesky publishes no view counts. Estimated reach assumes one in ten viewers interacts.
          reachRate: Math.min(1, Math.max(0.005, engagementRate * REACH_PER_INTERACTION)),
          engagementRate,
          rateCardMinor: null,
          posts: own.slice(0, 5).map((i) => (i.post.record.text ?? "").slice(0, 280)),
          bio: (p.description ?? "").slice(0, 200),
        };
      } catch {
        return null;
      }
    }),
  );

  return found
    .filter((d): d is Discovered => d !== null)
    .sort((x, y) => y.engagementRate - x.engagementRate)
    .slice(0, limit);
}

/* ------------------------------------------------------- delivery check -- */

export interface PostCheck {
  ok: boolean;
  reason: string;
  author?: string;
  text?: string;
}

/** Read a bsky.app post URL back from the network and check who posted it and what it says. */
export async function checkBlueskyPost(url: string, expectHandle: string, product: string, notBefore?: number): Promise<PostCheck> {
  const m = url.match(/bsky\.app\/profile\/([^/]+)\/post\/([a-z0-9]+)/i);
  if (!m) return { ok: false, reason: "Not a bsky.app post URL." };
  const [, actor, rkey] = m;
  let did = actor!;
  if (!did.startsWith("did:")) {
    const r = await get<{ did: string }>(`com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor!)}`);
    did = r.did;
  }
  const t = await get<{ thread: { post?: { author: { handle: string }; record: { text?: string; createdAt?: string }; indexedAt?: string } } }>(
    `app.bsky.feed.getPostThread?uri=${encodeURIComponent(`at://${did}/app.bsky.feed.post/${rkey}`)}&depth=0&parentHeight=0`,
  );
  const post = t.thread.post;
  if (!post) return { ok: false, reason: "The post could not be found." };
  const author = `@${post.author.handle}`;
  // A delivery is a post made for this deal: it has to be newer than the escrow.
  const posted = Date.parse(post.indexedAt ?? post.record.createdAt ?? "");
  if (notBefore && (!Number.isFinite(posted) || posted < notBefore)) {
    return { ok: false, reason: "That post was published before the deal was escrowed. Funds stay in escrow.", author };
  }
  const text = post.record.text ?? "";
  if (author.toLowerCase() !== expectHandle.toLowerCase()) {
    return { ok: false, reason: `Posted by ${author}, not ${expectHandle}. Funds stay in escrow.`, author, text };
  }
  const words = product.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  const hit = words.filter((w) => text.toLowerCase().includes(w));
  if (words.length && hit.length === 0) {
    return { ok: false, reason: "The post does not mention the product. Funds stay in escrow.", author, text };
  }
  return { ok: true, reason: `Verified: ${author} posted about it.`, author, text };
}
