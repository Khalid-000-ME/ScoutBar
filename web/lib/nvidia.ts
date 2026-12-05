/**
 * Inference through NVIDIA's hosted endpoint (OpenAI-compatible chat completions).
 * Server-only: reads NVIDIA_API_KEY from the environment.
 */

export const NVIDIA_MODEL = process.env.NVIDIA_MODEL ?? "nvidia/nemotron-3-ultra-550b-a55b";
const URL = "https://integrate.api.nvidia.com/v1/chat/completions";

export const hasNvidia = () => Boolean(process.env.NVIDIA_API_KEY);

export type Msg =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface Tool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export async function nvidiaComplete(
  messages: Msg[],
  opts: { tools?: Tool[]; maxTokens?: number; model?: string } = {},
): Promise<{ content: string; toolCalls: ToolCall[] }> {
  const res = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: opts.model ?? NVIDIA_MODEL,
      max_tokens: opts.maxTokens ?? 1500,
      temperature: 0,
      messages,
      ...(opts.tools ? { tools: opts.tools, tool_choice: "auto" } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`NVIDIA ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
  };
  const m = data.choices?.[0]?.message;
  return { content: m?.content ?? "", toolCalls: m?.tool_calls ?? [] };
}

export async function nvidiaChat(system: string, user: string, maxTokens = 1500): Promise<string> {
  const r = await nvidiaComplete(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    { maxTokens },
  );
  return r.content;
}

/** Ask for one JSON object and parse it. Throws if none comes back. */
export async function nvidiaJson<T>(system: string, user: string, maxTokens = 1500): Promise<T> {
  const raw = await nvidiaChat(`${system}\nReply with one JSON object only. No prose, no code fences.`, user, maxTokens);
  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!json) throw new Error("no JSON in model reply");
  return JSON.parse(json) as T;
}
