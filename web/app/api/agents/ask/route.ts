import { NextResponse } from "next/server";
import type { AgentEvent } from "@/lib/agents/types";
import { absorb, ceilingPer, type Brief } from "@/lib/brief";
import { hasNvidia, nvidiaJson } from "@/lib/llm";

/**
 * The business talks back after a run.
 *
 * The Lead reads the run's log and the message, then does one of three things:
 * answers it, changes the brief, or changes the brief and runs the agents
 * again. "Raise the budget to 50", "try $5 a signup", "run it again with a
 * broader product" all work, and a failed run is a starting point rather than
 * a dead end.
 *
 * The model proposes; code decides. Every number it suggests is validated, and
 * explicit numbers in the message itself are read by the same patterns as the
 * intake, so "budget 50" means 50 whatever the model thought.
 */

interface Changes {
  product?: string;
  conversion?: string;
  valueUsd?: number;
  budgetUsd?: number;
  keepPct?: number;
}

const num = (v: unknown, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined;
};

export async function POST(req: Request) {
  const { question, brief, log } = (await req.json()) as { question: string; brief: Brief; log: AgentEvent[] };
  if (!hasNvidia()) return NextResponse.json({ reply: "The agents need a model key to answer." });

  const transcript = (log ?? [])
    .filter((e) => e.kind !== "call")
    .map((e) => `${e.agent}${e.handle ? ` ${e.handle}` : ""}: ${e.text}`)
    .join("\n")
    .slice(-10_000);

  let decided: { reply?: string; changes?: Changes; rerun?: boolean };
  try {
    decided = await nvidiaJson(
      `You are the Lead agent of Scout Bar. The business has just seen a run of your agents and replies. Decide:
- If they ask a question, answer it from the run log (reply), with rerun false and no changes.
- If they want something different (budget, value per customer, share they keep, the product description, the customer type) or ask to try again, put only the changed fields in changes and set rerun true. Use numbers in dollars and keepPct as a percentage.
- If the last run found no deal, suggest what to change in reply, and only rerun if they asked.
You never set prices or ceilings, and you cannot approve deals. Fields: reply (one or two plain sentences), changes (object), rerun (boolean).`,
      `Current brief: ${JSON.stringify(brief)}\n\nLast run:\n${transcript}\n\nBusiness says: ${question}`,
      1500,
    );
  } catch {
    return NextResponse.json({ reply: "That did not reach the agents - try again." });
  }

  // The model's proposal, checked field by field.
  const c = decided.changes ?? {};
  const next: Brief = { ...brief };
  if (typeof c.product === "string" && c.product.trim()) next.product = c.product.trim().slice(0, 120);
  if (typeof c.conversion === "string" && c.conversion.trim()) next.conversion = c.conversion.trim().slice(0, 40);
  next.valueUsd = num(c.valueUsd, 0.01, 100_000) ?? next.valueUsd;
  next.budgetUsd = num(c.budgetUsd, 0.01, 10_000_000) ?? next.budgetUsd;
  next.keepPct = num(c.keepPct, 0, 95) ?? next.keepPct;

  // Explicit numbers in the message win: read them exactly as the intake would.
  const explicit = absorb({ keepPct: next.keepPct, product: next.product, conversion: next.conversion }, question);
  if (/budget|spend/i.test(question) && explicit.budgetUsd !== undefined) next.budgetUsd = explicit.budgetUsd;
  if (/worth|per\s+(signup|install|customer|lead|sale)|a\s+(signup|install|customer)/i.test(question) && explicit.valueUsd !== undefined) next.valueUsd = explicit.valueUsd;
  if (/keep\s*\d/i.test(question)) next.keepPct = explicit.keepPct;

  const changed = JSON.stringify(next) !== JSON.stringify(brief);
  const rerun = Boolean(decided.rerun) || (changed && /again|rerun|re-run|retry|try/i.test(question));
  let reply = String(decided.reply ?? "").trim() || (changed ? "Updated the brief." : "Noted.");
  if (changed) {
    reply += ` Brief: ${next.product}; ${next.conversion} worth $${next.valueUsd}; budget $${next.budgetUsd}; ceiling $${ceilingPer(next).toFixed(2)} per ${next.conversion}.`;
  }
  if (rerun) reply += " Running the agents again.";
  return NextResponse.json({ reply, ...(changed ? { brief: next } : {}), rerun });
}
