import { desc, sql, eq } from "drizzle-orm";
import { db } from "@/db";
import { solves } from "@/db/schema";
import { ensureSchema } from "@/lib/ensure-schema";
import { challenges } from "@/lib/labs";

export interface ScoreRow {
  player: string;
  score: number;
  solved: number;
  last: string;
}

export async function getScoreboard(limit = 100): Promise<ScoreRow[]> {
  await ensureSchema();
  const score = sql<number>`sum(${solves.points})::int`;
  const rows = await db
    .select({
      player: solves.player,
      score,
      solved: sql<number>`count(*)::int`,
      last: sql<string>`max(${solves.solvedAt})::text`,
    })
    .from(solves)
    .groupBy(solves.player)
    .orderBy(desc(score), sql`max(${solves.solvedAt}) asc`)
    .limit(limit);
  return rows;
}

export async function getSolvedIds(player: string): Promise<string[]> {
  await ensureSchema();
  const rows = await db.select({ id: solves.challengeId }).from(solves).where(eq(solves.player, player));
  return rows.map((r) => r.id);
}

/** Score for whoever is logged in, or null for guests. */
export async function getProgress(username: string | undefined): Promise<{ solved: Set<string>; score: number } | null> {
  if (!username) return null;
  const ids = await getSolvedIds(username);
  const solved = new Set(ids);
  const score = challenges.filter((c) => solved.has(c.id)).reduce((s, c) => s + c.points, 0);
  return { solved, score };
}
