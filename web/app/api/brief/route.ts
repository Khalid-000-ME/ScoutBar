import { NextResponse } from "next/server";
import { hasNvidia, nvidiaChat } from "@/lib/nvidia";
import { absorb, ceilingPer, EMPTY_BRIEF, nextQuestion, type Brief } from "@/lib/brief";

/**
 * One turn of the intake.
 *
 * The fields are read deterministically, so a brief means the same thing
 * whether or not a model is configured. When NVIDIA_API_KEY is set, Nemotron
 * (or Claude, with ANTHROPIC_API_KEY) fills in anything the patterns missed;
 * the arithmetic never goes to a model.
 */
export async function POST(req: Request) {
  const { brief = EMPTY_BRIEF, text = "" } = (await req.json()) as { brief?: Brief; text?: string };
  let next = absorb(brief, text);

  if ((hasNvidia() || process.env.ANTHROPIC_API_KEY) && nextQuestion(next) !== null) {
    try {
      next = { ...next, ...(await askModel(next, text)) };
    } catch {
      // The patterns already ran; a model failure costs nothing but polish.
    }
  }

  const q = nextQuestion(next);
  const reply =
    q ??
    `Got it. Each ${next.conversion} is worth $${next.valueUsd}, you keep ${next.keepPct}%, so I will never pay more than $${ceilingPer(next).toFixed(2)} per projected ${next.conversion}. Ready to find creators.`;
  return NextResponse.json({ brief: next, reply, complete: q === null });
}

const SYSTEM =
  "Extract campaign brief fields from the user's message. Reply with one JSON object only, with any of: product (string), conversion (a singular noun like 'signup'), valueUsd (number), budgetUsd (number). Omit fields not stated.";

async function askModel(b: Brief, text: string): Promise<Partial<Brief>> {
  const prompt = `Known so far: ${JSON.stringify(b)}\nMessage: ${text}`;
  const raw = hasNvidia() ? await nvidiaChat(SYSTEM, prompt) : await askClaude(prompt);
  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return {};
  const got = JSON.parse(json) as Partial<Brief>;
  // Never let a model overwrite something the business already said.
  return Object.fromEntries(Object.entries(got).filter(([k]) => b[k as keyof Brief] === undefined));
}

async function askClaude(prompt: string): Promise<string> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic();
  const msg = await client.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 300,
    system: SYSTEM,
    messages: [{ role: "user", content: prompt }],
  });
  const out = msg.content.find((c) => c.type === "text");
  return out && "text" in out ? out.text : "";
}
