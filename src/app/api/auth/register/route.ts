import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword, startSession } from "@/lib/auth";
import { ensureSchema } from "@/lib/ensure-schema";
import { allow, clientIp } from "@/lib/rate-limit";
import { passwordError, usernameError } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!allow(`register:${clientIp(req)}`, 10, 60 * 60_000)) {
    return Response.json({ error: "Too many sign-ups from this network. Try again later." }, { status: 429 });
  }
  let body: { username?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const badName = usernameError(username);
  if (badName) return Response.json({ error: badName, field: "username" }, { status: 400 });
  const badPassword = passwordError(password);
  if (badPassword) return Response.json({ error: badPassword, field: "password" }, { status: 400 });
  await ensureSchema();
  const inserted = await db
    .insert(users)
    .values({ username, passwordHash: await hashPassword(password) })
    .onConflictDoNothing()
    .returning({ id: users.id });
  if (inserted.length === 0) {
    return Response.json({ error: "That username is taken", field: "username" }, { status: 409 });
  }
  await startSession(inserted[0].id);
  return Response.json({ ok: true, username }, { status: 201 });
}
