import { challenges, toPublic } from "@/lib/labs";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ challenges: challenges.map(toPublic) });
}
