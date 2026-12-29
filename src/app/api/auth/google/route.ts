import { NextResponse, type NextRequest } from "next/server";
import { OAUTH_COOKIE, appUrl, googleEnabled, startOAuth } from "@/lib/google";
import { allow, clientIp } from "@/lib/rate-limit";
import { safeNext } from "@/lib/safe-next";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  if (!googleEnabled()) return NextResponse.redirect(new URL("/login?error=google_off", req.url));
  const base = appUrl();
  // The state cookie must live on the same origin Google redirects back to.
  if (req.headers.get("host") !== base.host) {
    return NextResponse.redirect(new URL(req.nextUrl.pathname + req.nextUrl.search, base));
  }
  if (!allow(`google:${clientIp(req)}`, 30, 10 * 60_000)) {
    return NextResponse.redirect(new URL("/login?error=google_rate", base));
  }
  const { url, state } = startOAuth(safeNext(req.nextUrl.searchParams.get("next") ?? undefined));
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_COOKIE, Buffer.from(JSON.stringify(state)).toString("base64url"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
    maxAge: 600,
  });
  return res;
}
