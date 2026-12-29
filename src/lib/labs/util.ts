import crypto from "node:crypto";
import type { NextRequest } from "next/server";

type H = Record<string, string>;

export function json(data: unknown, status = 200, headers: H = {}): Response {
  return new Response(JSON.stringify(data, null, 2) + "\n", {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

export function text(body: string, status = 200, headers: H = {}): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", ...headers },
  });
}

export function html(body: string, status = 200, headers: H = {}): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", ...headers },
  });
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Process-wide state that survives module reloads (dev) and is shared by all handlers. */
const g = globalThis as unknown as { __labStore?: Map<string, unknown> };
export function store<T>(name: string, init: () => T): T {
  g.__labStore ??= new Map();
  if (!g.__labStore.has(name)) g.__labStore.set(name, init());
  return g.__labStore.get(name) as T;
}

export function randomHex(bytes = 8): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function parseCookies(req: NextRequest): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = req.headers.get("cookie");
  if (!raw) return out;
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export function bearer(req: NextRequest): string | null {
  const h = req.headers.get("authorization");
  if (!h) return null;
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : null;
}

/* ------------------------------ JWT helpers ------------------------------ */

export function b64urlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export function b64urlDecode(input: string): Buffer {
  return Buffer.from(input, "base64url");
}

export interface Jwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  signingInput: string;
}

export function parseJwt(token: string): Jwt | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(b64urlDecode(parts[0]).toString("utf8"));
    const payload = JSON.parse(b64urlDecode(parts[1]).toString("utf8"));
    if (typeof header !== "object" || header === null) return null;
    if (typeof payload !== "object" || payload === null) return null;
    return { header, payload, signature: parts[2], signingInput: `${parts[0]}.${parts[1]}` };
  } catch {
    return null;
  }
}

export function hs256(signingInput: string, key: string | Buffer): string {
  return crypto.createHmac("sha256", key).update(signingInput).digest("base64url");
}

export function signHS256(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  key: string | Buffer,
): string {
  const input = `${b64urlEncode(JSON.stringify(header))}.${b64urlEncode(JSON.stringify(payload))}`;
  return `${input}.${hs256(input, key)}`;
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/* ------------------------- Safe SSRF sandbox fetch ------------------------ */

/** Secret that only the lab "fetcher" knows – internal endpoints require it. */
export const INTERNAL_TOKEN = store("internalToken", () => randomHex(16));

function isLoopback(u: URL): boolean {
  const h = u.hostname;
  return /^127\./.test(h) || h === "[::1]" || h === "::1" || h === "0.0.0.0" || h === "localhost";
}

export type LabFetchResult =
  | { ok: true; status: number; body: string; chain: string[] }
  | { ok: false; status: number; error: string };

/**
 * A deliberately-vulnerable URL fetcher, sandboxed: it can ONLY talk to loopback and
 * only to /api/lab/* paths, so it can never be used against real external targets.
 */
export async function labFetch(
  rawUrl: string,
  opts: { firstPrefix: string; hopPrefix: string; followRedirects: boolean; maxHops?: number },
): Promise<LabFetchResult> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, status: 400, error: "invalid url" };
  }
  const chain: string[] = [];
  const maxHops = opts.maxHops ?? 3;
  for (let hop = 0; hop <= maxHops; hop++) {
    if (url.protocol !== "http:") return { ok: false, status: 400, error: "only http:// is supported" };
    if (!isLoopback(url)) {
      return { ok: false, status: 403, error: "lab sandbox: only loopback targets are reachable" };
    }
    const prefix = hop === 0 ? opts.firstPrefix : opts.hopPrefix;
    if (!url.pathname.startsWith(prefix)) {
      return { ok: false, status: 403, error: `lab sandbox: path must start with ${prefix}` };
    }
    chain.push(url.toString());
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        headers: { "x-lab-internal": INTERNAL_TOKEN },
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      return { ok: false, status: 502, error: "upstream unreachable" };
    }
    if ([301, 302, 303, 307, 308].includes(res.status) && opts.followRedirects) {
      const loc = res.headers.get("location");
      if (!loc) return { ok: false, status: 502, error: "redirect without Location" };
      try {
        url = new URL(loc, url);
      } catch {
        return { ok: false, status: 502, error: "bad Location" };
      }
      continue;
    }
    const body = (await res.text()).slice(0, 4000);
    return { ok: true, status: res.status, body, chain };
  }
  return { ok: false, status: 508, error: "too many redirects" };
}
