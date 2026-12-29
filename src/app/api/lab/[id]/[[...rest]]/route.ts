import type { NextRequest } from "next/server";
import { getChallenge } from "@/lib/labs";
import { json } from "@/lib/labs/util";

export const dynamic = "force-dynamic";

async function handle(req: NextRequest, ctx: { params: Promise<{ id: string; rest?: string[] }> }) {
  const { id } = await ctx.params;
  const ch = getChallenge(id);
  if (!ch) return json({ error: "unknown challenge" }, 404);

  const url = new URL(req.url);
  // Use the RAW pathname: several challenges depend on un-decoded segments (double encoding etc.).
  const prefix = `/api/lab/${id}`;
  const idx = url.pathname.indexOf(prefix);
  const after = idx >= 0 ? url.pathname.slice(idx + prefix.length) : "";
  const rest = after.split("/").filter((s) => s.length > 0);

  try {
    return await ch.handler({ req, url, method: req.method, rest }, ch.flag);
  } catch (e) {
    console.error(`[lab ${id}]`, e);
    return json({ error: "internal lab error" }, 500);
  }
}

export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
  handle as HEAD,
  handle as OPTIONS,
};
