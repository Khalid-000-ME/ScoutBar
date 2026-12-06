import { readBloxmeta } from "@/lib/bloxchain";

export const dynamic = "force-dynamic";

/** Download a signed approval as a portable .bloxmeta.json, importable in bloxchain.app. */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const body = readBloxmeta(name);
  if (!body) return new Response("not found", { status: 404 });
  return new Response(body, {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="${name}"` },
  });
}
