import { ceilingFor, openAt } from "@scout/shared";
import { ceilingPer, type Brief } from "@/lib/brief";
import { publishAssessment } from "@/lib/hcs";
import { hasNvidia, NVIDIA_MODEL, nvidiaComplete, nvidiaJson, type Msg, type Tool } from "@/lib/llm";
import { apply, begin, MAX_TURNS, next, type NegotiationState, type Reply } from "./concede";
import { discoverBluesky } from "./discover";
import { samplePool, type Candidate } from "./pool";
import type { Emit } from "./types";

/**
 * Scout Bar's multi-agent run.
 *
 * The Lead is a language model with one tool per specialist agent. It decides
 * what happens next and explains why; the tools enforce the order, so the Lead
 * can ask for a negotiation before pricing and simply be told no.
 *
 *   Lead ── scout_creators ──▶ Scout       (model: fit and conversion range per creator)
 *        ── price_shortlist ─▶ Pricer      (arithmetic: ceilingFor, never a model)
 *        ── negotiate ───────▶ Negotiator  (rules: concede.ts; model writes the words)
 *                                 ⇅ Simulated creator (model, plays the other side)
 *        ── hand_to_business ▶ Closer      (summary for approval; moves no money)
 *
 * Three invariants hold whatever the models say: no model produces a price or
 * a ceiling, no agreed price is above its ceiling, and no money moves without
 * the business approving the deal itself.
 */

const usd = (minor: bigint) => `$${(Number(minor) / 1e6).toFixed(2)}`;
const toMinor = (n: number) => BigInt(Math.round(n * 1e6));

interface Scored extends Candidate {
  fit: number;
  conv: { low: number; mid: number; high: number };
  reason: string;
}
interface Priced extends Scored {
  ceilingMinor: bigint;
  openMinor: bigint;
  signups: number;
}
export interface Deal {
  handle: string;
  outcome: NegotiationState["outcome"];
  priceMinor: bigint | null;
  ceilingMinor: bigint;
  signups: number;
  turns: number;
}

interface Run {
  brief: Required<Pick<Brief, "product" | "conversion" | "valueUsd">> & Brief;
  emit: Emit;
  scored?: Scored[];
  priced?: Priced[];
  deals?: Deal[];
  done?: boolean;
  /** Where the creators came from: live Bluesky discovery, or the sample pool as a fallback. */
  source?: "bluesky" | "sample" | "mixed";
  /** The campaign id; names the run's records on the consensus topic. */
  briefId: string;
}

/* ------------------------------------------------------------------ Scout -- */

async function scout(run: Run, take: number): Promise<string> {
  // Live discovery first: the model picks search terms, Bluesky's public index answers.
  let pool: Candidate[] = [];
  // Words from the product itself, used if the model cannot suggest any.
  const STOP = new Set(["with", "your", "that", "this", "from", "for", "and", "hosted", "tool", "every", "each", "per", "request"]);
  const fallback = run.brief.product.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w)).slice(0, 3);
  try {
    const q = await nvidiaJson<{ terms: string[] }>(
      "Give 4 single-word topics that would appear in the profile bio of a hands-on creator whose followers would want this product, for example postgres or devops for a database tool. No words like influencer or creator. Field: terms (array of strings).",
      `Product: ${run.brief.product}. Customer: ${run.brief.conversion}.`,
      1500,
    ).catch(() => ({ terms: fallback }));
    const terms = [...(q.terms ?? []).map(String).filter(Boolean), ...fallback].slice(0, 4);
    run.emit({ agent: "scout", kind: "say", text: `Searching Bluesky for: ${terms.join(", ")}` });
    pool = await discoverBluesky(terms);
  } catch {
    pool = [];
  }
  if (pool.length >= 3) {
    run.source = "bluesky";
    run.emit({ agent: "scout", kind: "say", text: `Found ${pool.length} small creators on Bluesky. Reading their recent posts in parallel.` });
  } else {
    pool = samplePool();
    run.source = "sample";
    run.emit({ agent: "scout", kind: "say", text: `Bluesky gave too few matches; reading ${pool.length} creators from the sample pool instead.` });
  }
  const scoreAll = (list: Candidate[]) => Promise.all(
    list.map(async (c): Promise<Scored | null> => {
      try {
        const r = await nvidiaJson<{ fit: number; conv_low: number; conv_mid: number; conv_high: number; reason: string }>(
          "You score how well a creator's audience fits a product. fit is 0-100. conv_low/conv_mid/conv_high are the share (0-0.2) of the creator's relevant audience who would become the customer, with low <= mid <= high. reason is one short sentence. Never mention prices.",
          `Product: ${run.brief.product}\nCustomer: ${run.brief.conversion}\nCreator ${c.handle} on ${c.surface}, ${c.followers} followers.\nRecent posts:\n- ${c.posts.join("\n- ")}`,
        );
        const fit = Math.max(0, Math.min(100, Math.round(Number(r.fit) || 0)));
        const v = [r.conv_low, r.conv_mid, r.conv_high].map((x) => Math.max(0, Math.min(0.2, Number(x) || 0))).sort((a, b) => a - b);
        const s: Scored = { ...c, fit, conv: { low: v[0]!, mid: v[1]!, high: v[2]! }, reason: String(r.reason ?? "").slice(0, 200) };
        run.emit({ agent: "scout", kind: "result", handle: c.handle, text: `fit ${fit}: ${s.reason}`, data: { fit } });
        return s;
      } catch {
        run.emit({ agent: "scout", kind: "error", handle: c.handle, text: "could not score; left out" });
        return null;
      }
    }),
  );
  let scored = await scoreAll(pool);
  const good = (xs: (Scored | null)[]) => xs.filter((s): s is Scored => s !== null && s.fit >= 50);

  // Too few real accounts fit: widen to the sample pool, and say so.
  if (run.source === "bluesky" && good(scored).length < 2) {
    const sample = samplePool();
    run.source = "mixed";
    run.emit({ agent: "scout", kind: "say", text: `Only ${good(scored).length} Bluesky account${good(scored).length === 1 ? "" : "s"} fit well enough; adding ${sample.length} creators from the sample pool.` });
    scored = [...scored, ...(await scoreAll(sample))];
    pool = [...pool, ...sample];
  }

  run.scored = scored
    .filter((s): s is Scored => s !== null && s.fit >= 50)
    .sort((a, b) => b.fit - a.fit)
    .slice(0, take);
  return `Shortlisted ${run.scored.length} of ${pool.length}: ${run.scored.map((s) => `${s.handle} (fit ${s.fit})`).join(", ") || "none"}.`;
}

/* ----------------------------------------------------------------- Pricer -- */

function price(run: Run): string {
  const value = toMinor(run.brief.valueUsd);
  run.priced = (run.scored ?? []).map((s) => {
    const c = ceilingFor({
      followers: s.followers,
      observedReachRate: s.reachRate,
      fitScore: s.fit,
      convRateEst: s.conv,
      valuePerConversionMinor: value,
      targetMarginBps: run.brief.keepPct * 100,
    });
    const p: Priced = { ...s, ceilingMinor: c.ceilingMinor, openMinor: openAt(s.rateCardMinor, c.ceilingMinor), signups: c.conversions.mid };
    // Real accounts only: the projection is timestamped on Hedera before any deal exists.
    if (s.surface === "bluesky") {
      publishAssessment({
        briefId: run.briefId,
        handle: s.handle,
        fit: s.fit,
        reachRate: s.reachRate,
        relevantAudience: c.relevantAudience,
        conv: s.conv,
        ceilingMinor: c.ceilingMinor,
        openMinor: p.openMinor,
        model: NVIDIA_MODEL,
      });
    }
    run.emit({
      agent: "pricer",
      kind: "result",
      handle: s.handle,
      text: `${c.conversions.mid} projected × $${run.brief.valueUsd} × ${100 - run.brief.keepPct}% = ceiling ${usd(c.ceilingMinor)}, open at ${usd(p.openMinor)}`,
    });
    return p;
  });
  // A creator who projects no signups has a ceiling of zero: there is nothing to negotiate.
  for (const p of run.priced.filter((x) => x.ceilingMinor === 0n)) {
    run.emit({ agent: "pricer", kind: "say", handle: p.handle, text: "projects no signups at this value; not approached" });
  }
  run.priced = run.priced.filter((x) => x.ceilingMinor > 0n);
  if (run.source === "bluesky") {
    run.emit({ agent: "pricer", kind: "say", text: "Each projection is timestamped on Hedera Consensus Service before any deal, with the handle hashed." });
    run.emit({ agent: "pricer", kind: "say", text: "Reach is estimated from public interactions (assumes 1 in 10 viewers interacts); Bluesky publishes no view counts." });
  }
  return `Ceilings set for ${run.priced.length}: ${run.priced.map((p) => `${p.handle} ${usd(p.ceilingMinor)}`).join(", ") || "none above zero"}.`;
}

/* ------------------------------------------------------------- Negotiator -- */

/** What the simulated creator will privately accept: their rate card, or a going rate on reach. */
function floorOf(p: Priced): bigint {
  return p.rateCardMinor ?? toMinor(Math.max(0.5, p.followers * p.reachRate * 0.004));
}

async function haggle(run: Run, p: Priced): Promise<Deal> {
  const floor = floorOf(p);
  let st = begin(p.openMinor, p.ceilingMinor);
  let reply: Reply | null = null;
  const said: string[] = [];

  while (st.outcome === null) {
    const move = next(st, reply);
    st = apply(st, move);
    if (move.kind === "open" || move.kind === "counter") {
      const words = await nvidiaJson<{ message: string }>(
        "You are a brand's negotiator writing a short, friendly DM to a creator. State the offered price exactly as given. One or two sentences. Field: message.",
        `Product: ${run.brief.product}. Offer: ${usd(move.priceMinor)} for one post. ${move.kind === "counter" ? "This is a counter-offer." : "This is the opening offer."}`,
        600,
      ).catch(() => ({ message: `Offering ${usd(move.priceMinor)} for one post about ${run.brief.product}.` }));
      run.emit({ agent: "negotiator", kind: "say", handle: p.handle, text: words.message, data: { offer: usd(move.priceMinor) } });
      said.push(`Brand: ${words.message}`);

      const r = await nvidiaJson<{ decision: "accept" | "counter" | "refuse"; ask_usd?: number; message: string }>(
        `You role-play a small creator replying to a sponsorship DM. Your private minimum is ${usd(floor)}; never accept below it. If the offer meets it, accept. Otherwise counter with an ask at or above your minimum, or refuse if it is far off. Fields: decision (accept|counter|refuse), ask_usd (number, when countering), message (one sentence).`,
        said.join("\n"),
        600,
      ).catch(() => null);
      if (!r) {
        reply = { kind: "silence" };
        run.emit({ agent: "creator", kind: "say", handle: p.handle, text: "(no reply)" });
        continue;
      }
      const offered = move.priceMinor;
      // The creator's floor is held in code too, so a model slip cannot fake a deal.
      if (r.decision === "accept" && offered >= floor) reply = { kind: "accept" };
      else if (r.decision === "refuse") reply = { kind: "refuse" };
      else {
        const ask = toMinor(Math.max(Number(r.ask_usd) || 0, Number(floor) / 1e6));
        reply = { kind: "counter", priceMinor: ask };
      }
      run.emit({ agent: "creator", kind: "say", handle: p.handle, text: r.message, data: { decision: reply.kind } });
      said.push(`Creator: ${r.message}`);
    }
  }

  const priceMinor = st.outcome === "agreed" ? (st.offers[st.offers.length - 1] ?? null) : null;
  run.emit({
    agent: "negotiator",
    kind: "result",
    handle: p.handle,
    text:
      st.outcome === "agreed"
        ? `agreed at ${usd(priceMinor!)} under a ${usd(p.ceilingMinor)} ceiling, in ${st.turns} turns`
        : st.outcome === "over_ceiling"
          ? `walked away: they would not come under ${usd(p.ceilingMinor)}`
          : st.outcome === "refused"
            ? "they declined; they will not be approached again"
            : "no reply; closed",
  });
  return { handle: p.handle, outcome: st.outcome, priceMinor, ceilingMinor: p.ceilingMinor, signups: p.signups, turns: st.turns };
}

async function negotiate(run: Run): Promise<string> {
  const list = run.priced ?? [];
  run.emit({ agent: "negotiator", kind: "say", text: `Opening ${list.length} negotiations at once, ${MAX_TURNS} turns at most each.` });
  run.deals = await Promise.all(list.map((p) => haggle(run, p)));
  const agreed = run.deals.filter((d) => d.outcome === "agreed");
  return `${agreed.length} agreed, ${run.deals.length - agreed.length} closed without a deal.`;
}

/* ----------------------------------------------------------------- Closer -- */

function close(run: Run, note: string): string {
  // Cheapest per projected customer first, and stop at the budget (price plus the 15% fee).
  const budget = run.brief.budgetUsd ? toMinor(run.brief.budgetUsd) : null;
  const ranked = (run.deals ?? [])
    .filter((d) => d.outcome === "agreed")
    .sort((x, y) => Number(x.priceMinor!) / Math.max(1, x.signups) - Number(y.priceMinor!) / Math.max(1, y.signups));
  const agreed: Deal[] = [];
  let spent = 0n;
  for (const d of ranked) {
    const cost = (d.priceMinor! * 115n) / 100n;
    if (budget !== null && spent + cost > budget) {
      run.emit({ agent: "closer", kind: "say", handle: d.handle, text: `left out: it would take the campaign over its $${run.brief.budgetUsd} budget` });
      continue;
    }
    spent += cost;
    agreed.push(d);
  }
  const total = agreed.reduce((s, d) => s + (d.priceMinor ?? 0n), 0n);
  run.done = true;
  run.emit({
    agent: "closer",
    kind: "done",
    text: agreed.length
      ? `Slate ready: ${agreed.length} deals, ${usd(total)} in total plus the 15% fee. Nothing is committed; approving and escrowing each deal is the business's step.`
      : ranked.length > 0
        ? `${ranked.length} ${ranked.length === 1 ? "deal was" : "deals were"} agreed under the ceiling, but none fits the ${run.brief.budgetUsd ? `$${run.brief.budgetUsd} ` : ""}budget with the 15% fee. Raise the budget to take ${ranked.length === 1 ? "it" : "them"}.`
        : (run.deals ?? []).length === 0
          ? "No creator fit this brief well enough to approach. Try a broader product description or a higher value per customer."
          : "No deal came in under its ceiling. Nothing to approve.",
    data: {
      deals: (run.deals ?? []).map((d) => ({
        ...d,
        priceMinor: d.priceMinor?.toString() ?? null,
        ceilingMinor: d.ceilingMinor.toString(),
        inSlate: agreed.includes(d),
      })),
      note,
      source: run.source,
    },
  });
  return "Handed to the business.";
}

/* ------------------------------------------------------------------- Lead -- */

const TOOLS: Tool[] = [
  { type: "function", function: { name: "scout_creators", description: "Send the Scout agent to score every creator in the pool for fit and shortlist the best.", parameters: { type: "object", properties: { take: { type: "integer", description: "how many to shortlist, 2-5" } }, required: [] } } },
  { type: "function", function: { name: "price_shortlist", description: "Send the Pricer to compute a hard price ceiling for each shortlisted creator.", parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "negotiate", description: "Send the Negotiator to negotiate with every priced creator in parallel, never above their ceiling.", parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "hand_to_business", description: "Send the Closer to hand the agreed deals to the business for approval. Ends the run.", parameters: { type: "object", properties: { note: { type: "string", description: "one sentence for the business" } }, required: ["note"] } } },
];

async function tool(run: Run, name: string, args: Record<string, unknown>): Promise<string> {
  if (name === "scout_creators") return scout(run, Math.max(2, Math.min(5, Number(args.take) || 4)));
  if (name === "price_shortlist") return run.scored ? price(run) : "Refused: nothing is shortlisted yet. Call scout_creators first.";
  if (name === "negotiate") return run.priced ? negotiate(run) : "Refused: no ceilings yet. Call price_shortlist first.";
  if (name === "hand_to_business") return run.deals ? close(run, String(args.note ?? "")) : "Refused: nothing has been negotiated yet.";
  return `Unknown tool ${name}.`;
}

export async function orchestrate(brief: Brief, emit: Emit, briefId = `run-${Date.now().toString(36)}`): Promise<void> {
  if (!brief.product || !brief.conversion || !brief.valueUsd) throw new Error("The brief is not complete.");
  if (!hasNvidia()) throw new Error("NVIDIA_API_KEY is not set.");
  const run: Run = { brief: brief as Run["brief"], emit, briefId };

  const msgs: Msg[] = [
    {
      role: "system",
      content:
        "You are the Lead agent of Scout Bar, which buys promo posts from small creators priced by what a customer is worth. You run a team: Scout, Pricer, Negotiator, Closer. Work through them with tools, one call at a time, in the order the work needs. Before each call, say in one short sentence what you are doing and why. You never set or suggest prices.",
    },
    {
      role: "user",
      content: `Brief: product "${brief.product}". Customer: ${brief.conversion}, worth $${brief.valueUsd}. Business keeps ${brief.keepPct}%, so at most $${ceilingPer(brief).toFixed(2)} per projected ${brief.conversion}.${brief.budgetUsd ? ` Budget $${brief.budgetUsd}.` : ""} Run the campaign.`,
    },
  ];

  for (let step = 0; step < 8 && !run.done; step++) {
    const r = await nvidiaComplete(msgs, { tools: TOOLS, maxTokens: 1200 });
    if (r.content.trim()) emit({ agent: "lead", kind: "say", text: r.content.trim() });
    if (r.toolCalls.length === 0) {
      msgs.push({ role: "assistant", content: r.content });
      msgs.push({ role: "user", content: "Continue with the next tool call." });
      continue;
    }
    msgs.push({ role: "assistant", content: r.content || null, tool_calls: r.toolCalls });
    for (const call of r.toolCalls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {}
      emit({ agent: "lead", kind: "call", text: `→ ${call.function.name}` });
      const out = await tool(run, call.function.name, args);
      msgs.push({ role: "tool", tool_call_id: call.id, content: out });
    }
  }

  // If the Lead stalls, finish the work in order so the run always ends cleanly.
  if (!run.done) {
    if (!run.scored) await tool(run, "scout_creators", {});
    if (!run.priced) await tool(run, "price_shortlist", {});
    if (!run.deals) await tool(run, "negotiate", {});
    close(run, "Run completed.");
  }
}
