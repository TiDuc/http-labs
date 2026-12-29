import { db } from "@/db";
import { solves } from "@/db/schema";
import { currentUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/ensure-schema";
import { getChallenge } from "@/lib/labs";
import { safeEqual } from "@/lib/labs/util";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Log in to submit flags" }, { status: 401 });
  if (!allow(`submit:${user.id}`, 30, 60_000)) {
    return Response.json({ error: "Too many submissions. Wait a minute." }, { status: 429 });
  }
  let body: { id?: unknown; flag?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : "";
  const flag = typeof body.flag === "string" ? body.flag.trim() : "";
  const ch = getChallenge(id);
  if (!ch) return Response.json({ error: "Unknown challenge" }, { status: 404 });
  if (!flag || !safeEqual(flag, ch.flag)) {
    return Response.json({ correct: false, message: "Wrong flag" });
  }
  await ensureSchema();
  const inserted = await db
    .insert(solves)
    .values({ player: user.username, challengeId: ch.id, points: ch.points })
    .onConflictDoNothing()
    .returning({ id: solves.id });
  return Response.json({
    correct: true,
    firstTime: inserted.length > 0,
    points: ch.points,
    message: inserted.length > 0 ? `Correct. +${ch.points} pts` : "Correct. Already solved.",
  });
}
