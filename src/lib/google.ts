import crypto from "node:crypto";

/**
 * Google sign-in (OpenID Connect, authorization code + PKCE).
 * The redirect URI is built from APP_URL, never from the Host header: lab h03 teaches
 * players to spoof Host, so it must not decide where Google sends the code.
 */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

export const OAUTH_COOKIE = "hl_oauth";
export const PENDING_COOKIE = "hl_google_pending";
const PENDING_TTL_MS = 15 * 60_000;

export function googleEnabled(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.APP_URL);
}

export function appUrl(): URL {
  return new URL(process.env.APP_URL!);
}

export function redirectUri(): string {
  return new URL("/api/auth/google/callback", appUrl()).toString();
}

export interface OAuthState {
  state: string;
  verifier: string;
  nonce: string;
  next: string;
}

export function startOAuth(next: string): { url: string; state: OAuthState } {
  const state: OAuthState = {
    state: crypto.randomBytes(16).toString("base64url"),
    verifier: crypto.randomBytes(32).toString("base64url"),
    nonce: crypto.randomBytes(16).toString("base64url"),
    next,
  };
  const challenge = crypto.createHash("sha256").update(state.verifier).digest("base64url");
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid profile",
    state: state.state,
    nonce: state.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), state };
}

export interface GoogleIdentity {
  sub: string;
  name: string;
}

/** Exchanges the code and checks the ID token's claims. */
export async function finishOAuth(code: string, saved: OAuthState): Promise<GoogleIdentity> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
      code_verifier: saved.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`token endpoint returned ${res.status}`);
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error("no id_token");

  // The token came straight from Google's token endpoint over TLS, so its signature does not
  // need re-checking (per Google's OIDC docs); the claims still do.
  const claims = JSON.parse(Buffer.from(id_token.split(".")[1] ?? "", "base64url").toString("utf8")) as Record<
    string,
    unknown
  >;
  if (!ISSUERS.has(String(claims.iss))) throw new Error("bad iss");
  if (claims.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error("bad aud");
  if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now()) throw new Error("expired");
  if (claims.nonce !== saved.nonce) throw new Error("bad nonce");
  if (typeof claims.sub !== "string" || !claims.sub) throw new Error("no sub");
  return { sub: claims.sub, name: typeof claims.name === "string" ? claims.name : "" };
}

/* ---- First sign-in: the verified identity waits in a signed cookie until a username is picked ---- */

function hmac(data: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for Google sign-in");
  return crypto.createHmac("sha256", secret).update(data).digest("base64url");
}

export function sealPending(id: GoogleIdentity & { next: string }): string {
  const data = Buffer.from(JSON.stringify({ ...id, exp: Date.now() + PENDING_TTL_MS })).toString("base64url");
  return `${data}.${hmac(data)}`;
}

export function openPending(raw: string | undefined): (GoogleIdentity & { next: string }) | null {
  if (!raw) return null;
  const [data, sig] = raw.split(".");
  if (!data || !sig) return null;
  const expected = Buffer.from(hmac(data));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !crypto.timingSafeEqual(expected, got)) return null;
  try {
    const v = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (typeof v.exp !== "number" || v.exp < Date.now() || typeof v.sub !== "string") return null;
    return { sub: v.sub, name: String(v.name ?? ""), next: String(v.next ?? "/") };
  } catch {
    return null;
  }
}

/** "Nguyễn Văn Đức" -> "Nguyen_Van_Duc", trimmed to a valid username. */
export function suggestUsername(name: string): string {
  const ascii = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, (c) => (c === "đ" ? "d" : "D"))
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 24);
  return ascii.length >= 2 ? ascii : "";
}
