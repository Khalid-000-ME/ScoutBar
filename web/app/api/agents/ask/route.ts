import { NextResponse } from "next/server";
import type { AgentEvent } from "@/lib/agents/types";
import type { Brief } from "@/lib/brief";
import { hasNvidia, nvidiaChat } from "@/lib/nvidia";

/**
 * A follow-up question after a run, answered by the Lead agent from that run's own log.
 * It explains what happened; it never changes a price or commits a deal.
 */
export async function POST(req: Request) {
  const { question, brief, log } = (await req.json()) as { question: string; brief: Brief; log: AgentEvent[] };
  if (!hasNvidia()) return NextResponse.json({ reply: "The agents need NVIDIA_API_KEY to answer." });

  const transcript = (log ?? [])
    .filter((e) => e.kind !== "call")
    .map((e) => `${e.agent}${e.handle ? ` ${e.handle}` : ""}: ${e.text}`)
    .join("\n")
    .slice(-12_000);

  try {
    const reply = await nvidiaChat(
      "You are the Lead agent of Scout Bar. Answer the business's question about the campaign run below, briefly and plainly, using only what the log says. You cannot change prices or approve deals; if asked to, say approving and escrowing is the business's step. No markdown.",
      `Brief: ${JSON.stringify(brief)}\n\nRun log:\n${transcript}\n\nQuestion: ${question}`,
      1200,
    );
    return NextResponse.json({ reply: reply.trim() || "I could not answer that from this run." });
  } catch {
    return NextResponse.json({ reply: "That did not reach the agents - try again." });
  }
}
