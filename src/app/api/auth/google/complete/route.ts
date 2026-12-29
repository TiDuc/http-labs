import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { users } from "@/db/schema";
import { startSession } from "@/lib/auth";
import { ensureSchema } from "@/lib/ensure-schema";
import { PENDING_COOKIE, openPending } from "@/lib/google";
import { usernameError } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const jar = await cookies();
  const pending = openPending(jar.get(PENDING_COOKIE)?.value);
  if (!pending) return Response.json({ error: "Sign-in expired. Continue with Google again." }, { status: 401 });

  let body: { username?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const badName = usernameError(username);
  if (badName) return Response.json({ error: badName, field: "username" }, { status: 400 });

  await ensureSchema();
  const inserted = await db
    .insert(users)
    .values({ username, googleSub: pending.sub })
    .onConflictDoNothing()
    .returning({ id: users.id });
  let userId = inserted[0]?.id;
  if (!userId) {
    // Either the name is taken, or this Google account finished sign-up in another tab.
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.googleSub, pending.sub)).limit(1);
    if (!existing) return Response.json({ error: "That username is taken", field: "username" }, { status: 409 });
    userId = existing.id;
  }
  await startSession(userId);
  jar.delete(PENDING_COOKIE);
  return Response.json({ ok: true, next: pending.next });
}
