import { store } from "@/lib/labs/util";

/** Fixed-window in-memory limiter. Returns true when the call is allowed. */
export function allow(key: string, limit: number, windowMs: number): boolean {
  const hits = store("rateLimit", () => new Map<string, { n: number; reset: number }>());
  const now = Date.now();
  if (hits.size > 10_000) hits.clear();
  const h = hits.get(key);
  if (!h || now > h.reset) {
    hits.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  h.n += 1;
  return h.n <= limit;
}

/** Client IP as seen through Cloudflare Tunnel, falling back to the first X-Forwarded-For hop. */
export function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
