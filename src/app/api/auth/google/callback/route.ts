import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { startSession } from "@/lib/auth";
import { ensureSchema } from "@/lib/ensure-schema";
import {
  OAUTH_COOKIE,
  PENDING_COOKIE,
  appUrl,
  finishOAuth,
  googleEnabled,
  sealPending,
  type OAuthState,
} from "@/lib/google";
import { safeNext } from "@/lib/safe-next";

export const dynamic = "force-dynamic";

function fail(reason: string): NextResponse {
  const res = NextResponse.redirect(new URL(`/login?error=${reason}`, appUrl()));
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });
  return res;
}

export async function GET(req: NextRequest) {
  if (!googleEnabled()) return NextResponse.redirect(new URL("/login?error=google_off", req.url));
  const q = req.nextUrl.searchParams;
  if (q.get("error")) return fail("google_cancelled");

  let saved: OAuthState;
  try {
    saved = JSON.parse(Buffer.from(req.cookies.get(OAUTH_COOKIE)?.value ?? "", "base64url").toString("utf8"));
  } catch {
    return fail("google_expired");
  }
  const code = q.get("code");
  if (!code || !saved?.state || q.get("state") !== saved.state) return fail("google_expired");

  let identity;
  try {
    identity = await finishOAuth(code, saved);
  } catch (e) {
    console.error("[google] sign-in failed:", e);
    return fail("google_failed");
  }

  const next = safeNext(saved.next);
  await ensureSchema();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.googleSub, identity.sub)).limit(1);
  if (user) {
    const res = NextResponse.redirect(new URL(next, appUrl()));
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });
    await startSession(user.id, res);
    return res;
  }

  // First visit: hold the verified identity until the player picks a username.
  const res = NextResponse.redirect(new URL("/welcome", appUrl()));
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });
  res.cookies.set(PENDING_COOKIE, sealPending({ ...identity, next }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 15 * 60,
  });
  return res;
}
