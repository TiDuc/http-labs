import { getScoreboard } from "@/lib/scoreboard";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ scoreboard: await getScoreboard() });
}
