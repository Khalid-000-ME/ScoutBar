/**
 * Inference through NVIDIA's hosted endpoint (OpenAI-compatible chat completions).
 * Server-only: reads NVIDIA_API_KEY from the environment.
 */

export const NVIDIA_MODEL = process.env.NVIDIA_MODEL ?? "nvidia/nemotron-3-ultra-550b-a55b";
const URL = "https://integrate.api.nvidia.com/v1/chat/completions";

export const hasNvidia = () => Boolean(process.env.NVIDIA_API_KEY);

export async function nvidiaChat(system: string, user: string, maxTokens = 800): Promise<string> {
  const res = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: NVIDIA_MODEL,
      max_tokens: maxTokens,
      temperature: 0,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`NVIDIA ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
  return data.choices?.[0]?.message?.content ?? "";
}
