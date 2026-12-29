import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { PASSWORD_MAX, startSession, verifyPassword } from "@/lib/auth";
import { ensureSchema } from "@/lib/ensure-schema";
import { allow, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { username?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const ipOk = allow(`login:${clientIp(req)}`, 30, 10 * 60_000);
  const userOk = allow(`login-user:${username.toLowerCase()}`, 10, 10 * 60_000);
  if (!ipOk || !userOk) {
    return Response.json({ error: "Too many attempts. Wait a few minutes." }, { status: 429 });
  }
  if (!username || !password || password.length > PASSWORD_MAX) {
    return Response.json({ error: "Wrong username or password" }, { status: 401 });
  }
  await ensureSchema();
  const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  if (!user || !user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return Response.json({ error: "Wrong username or password" }, { status: 401 });
  }
  await startSession(user.id);
  return Response.json({ ok: true, username: user.username });
}
