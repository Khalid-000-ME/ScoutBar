import { orchestrate } from "@/lib/agents/orchestrator";
import type { AgentEvent } from "@/lib/agents/types";
import type { Brief } from "@/lib/brief";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Runs the agents on a brief and streams their log as newline-delimited JSON. */
export async function POST(req: Request) {
  const { brief, chatId } = (await req.json()) as { brief: Brief; chatId?: string };
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const emit = (e: AgentEvent) => ctrl.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
      try {
        await orchestrate(brief, emit, chatId || undefined);
      } catch (e) {
        emit({ agent: "lead", kind: "error", text: e instanceof Error ? e.message : String(e) });
      }
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
