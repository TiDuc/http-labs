import crypto from "node:crypto";
import path from "node:path";
import type { ChallengeDef } from "./types";
import {
  INTERNAL_TOKEN,
  b64urlEncode,
  bearer,
  hs256,
  json,
  labFetch,
  parseJwt,
  randomHex,
  safeEqual,
  signHS256,
  store,
  text,
} from "./util";
import { simulate, type Rule } from "./smuggling";

/* ------------------------------ shared bits ------------------------------ */

function smuggleHandler(front: Rule, back: Rule, intro: string): ChallengeDef["handler"] {
  return async ({ req, method, rest }, flag) => {
    const p = rest.join("/");
    if (method !== "POST" || p !== "raw") {
      return json({
        about: intro,
        usage: "POST /raw with the RAW HTTP request text as the body (Content-Type: text/plain). Use --data-binary with curl.",
        frontend: `frames requests using ${front === "CL" ? "Content-Length" : "Transfer-Encoding: chunked"}`,
        backend: `frames requests using ${back === "CL" ? "Content-Length" : "Transfer-Encoding: chunked"}`,
        rules: ["The frontend blocks every request whose path starts with /admin.", "The backend serves /admin without question."],
        tip: "Line endings are normalised to CRLF before parsing. Content-Length counts bytes AFTER that.",
      });
    }
    const raw = await req.text();
    if (raw.length > 8192) return json({ error: "Request too large" }, 413);
    const r = simulate(raw, front, back, flag);
    return json({ trace: r.trace, backend_responses: r.responses });
  };
}

const x03Keys = () =>
  store("x03Keys", () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    return { publicKey, privateKey, publicPem: publicKey.export({ type: "spki", format: "pem" }) as string };
  });

function pctDecode(s: string): Buffer {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "%" && /^[0-9a-fA-F]{2}$/.test(s.slice(i + 1, i + 3))) {
      out.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      out.push(s.charCodeAt(i) & 0xff);
    }
  }
  return Buffer.from(out);
}

const x06Secret = () => store("x06Secret", () => crypto.randomBytes(16));
const x06Sig = (data: Buffer) => crypto.createHash("sha256").update(Buffer.concat([x06Secret(), data])).digest("hex");

const X05_DEFAULT_HOST = "cdn.lab.internal";
const X07_ALLOWED_PREFIX = "https://app.lab.internal";

function mergeInto(t: Record<string, unknown>, s: Record<string, unknown>, depth = 0): void {
  if (depth > 6) return;
  for (const k of Object.keys(s)) {
    if (k === "constructor" || k === "prototype") continue; // lab guard: can never reach the real Object.prototype
    const sv = s[k];
    if (sv && typeof sv === "object" && !Array.isArray(sv)) {
      const cur = t[k];
      if (cur === Object.prototype || typeof cur === "function") continue; // lab guard
      if (typeof cur !== "object" || cur === null) t[k] = {};
      mergeInto(t[k] as Record<string, unknown>, sv as Record<string, unknown>, depth + 1);
    } else {
      t[k] = sv;
    }
  }
}

export const expert: ChallengeDef[] = [
  {
    id: "x01",
    title: "Smuggler: CL.TE",
    category: "Request Smuggling",
    flag: "CTF{cl_te_smuggl3d_p4st_th3_pr0xy}",
    handler: smuggleHandler("CL", "TE", "Frontend=CL, Backend=TE (CL.TE desync)"),
  },
  {
    id: "x02",
    title: "Smuggler: TE.CL",
    category: "Request Smuggling",
    flag: "CTF{t3_cl_ch4nk3d_4nd_sm4ggl3d}",
    handler: smuggleHandler("TE", "CL", "Frontend=TE, Backend=CL (TE.CL desync)"),
  },
  {
    id: "x03",
    title: "JWT: Key Confusion",
    category: "JWT",
    flag: "CTF{rs256_t0_hs256_k3y_c0nfus10n}",
    handler: ({ req, rest }, flag) => {
      const keys = x03Keys();
      const p = rest.join("/");
      if (p === "public.pem") return text(keys.publicPem);
      if (p === "jwks") return json({ alg: "RS256", public_key_pem: keys.publicPem });
      if (p === "login") {
        const header = b64urlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
        const payload = b64urlEncode(JSON.stringify({ sub: "guest", role: "user" }));
        const sig = crypto.sign("sha256", Buffer.from(`${header}.${payload}`), keys.privateKey).toString("base64url");
        return json({ token: `${header}.${payload}.${sig}` });
      }
      if (p === "admin") {
        const t = bearer(req);
        const jwt = t ? parseJwt(t) : null;
        if (!jwt) return json({ error: "Send 'Authorization: Bearer <jwt>'" }, 401);
        const alg = String(jwt.header.alg ?? "");
        let ok = false;
        if (alg === "RS256") {
          ok = crypto.verify("sha256", Buffer.from(jwt.signingInput), keys.publicKey, Buffer.from(jwt.signature, "base64url"));
        } else if (alg === "HS256") {
          ok = safeEqual(hs256(jwt.signingInput, keys.publicPem), jwt.signature); // BUG: public key used as HMAC secret
        } else return json({ error: `Unsupported alg ${alg}` }, 401);
        if (!ok) return json({ error: "Bad signature" }, 401);
        return jwt.payload.role === "admin" ? json({ flag }) : json({ error: "Admins only" }, 403);
      }
      return json({ endpoints: ["/login", "/jwks", "/public.pem", "/admin"].map((e) => "/api/lab/x03" + e) });
    },
  },
  {
    id: "x04",
    title: "Prototype Pollution",
    category: "JSON / Logic",
    flag: "CTF{pr0t0typ3_p0llut10n_v14_j50n}",
    handler: async ({ req, url, method, rest }, flag) => {
      const sessions = store("x04", () => new Map<string, { proto: Record<string, unknown>; prefs: Record<string, unknown> }>());
      const sid = url.searchParams.get("sid");
      if (!sid || !/^[A-Za-z0-9_-]{1,40}$/.test(sid)) return json({ usage: "Add ?sid=<yourname>. POST /settings (JSON), GET /admin" }, 400);
      if (sessions.size > 2000) sessions.clear();
      let s = sessions.get(sid);
      if (!s) {
        const proto: Record<string, unknown> = {};
        s = { proto, prefs: Object.create(proto) as Record<string, unknown> };
        sessions.set(sid, s);
      }
      const p = rest.join("/");
      if (p === "settings") {
        if (method !== "POST") return json({ error: "POST JSON" }, 405);
        let body: Record<string, unknown>;
        try {
          body = await req.json();
        } catch {
          return json({ error: "Invalid JSON" }, 400);
        }
        if (typeof body !== "object" || body === null || Array.isArray(body)) return json({ error: "Object expected" }, 400);
        mergeInto(s.prefs, body);
        return json({ ok: true, prefs: { ...s.prefs } });
      }
      if (p === "admin") {
        const fresh = Object.create(s.proto) as Record<string, unknown>; // a brand-new user object
        fresh.name = "guest";
        return fresh.isAdmin ? json({ flag }) : json({ error: "Admins only", isAdmin: fresh.isAdmin ?? false }, 403);
      }
      return json({ endpoints: ["POST /settings", "GET /admin"] });
    },
  },
  {
    id: "x05",
    title: "Cache Poisoning",
    category: "Web Cache",
    flag: "CTF{unk3y3d_h34d3r_c4ch3_p01s0n}",
    handler: ({ req, url, method, rest }, flag) => {
      const cache = store("x05", () => new Map<string, { body: string; at: number }>());
      const p = rest.join("/");
      const cb = url.searchParams.get("cb") ?? "";
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(cb)) {
        return json({ usage: "GET /page?cb=<key> and POST /visit?cb=<key>" }, p === "" ? 200 : 400);
      }
      if (cache.size > 2000) cache.clear();
      const render = (host: string) => `<html><head><script src="https://${host}/static/app.js"></script></head><body>Welcome</body></html>`;
      const lookup = (host: string): { body: string; hit: boolean } => {
        const e = cache.get(cb);
        if (e && Date.now() - e.at < 120_000) return { body: e.body, hit: true };
        const body = render(host);
        cache.set(cb, { body, at: Date.now() });
        return { body, hit: false };
      };
      if (p === "page" && method === "GET") {
        const host = (req.headers.get("x-forwarded-host") ?? X05_DEFAULT_HOST).slice(0, 100);
        const r = lookup(host);
        return text(r.body, 200, { "X-Cache": r.hit ? "HIT" : "MISS" });
      }
      if (p === "visit" && method === "POST") {
        const r = lookup(X05_DEFAULT_HOST); // the victim sends no special header
        const m = /<script src="https:\/\/([^/"]*)\/static\/app\.js">/.exec(r.body);
        const host = m?.[1] ?? "";
        if (host !== X05_DEFAULT_HOST) {
          return json({ victim: `loaded script from https://${host}/static/app.js`, exfiltrated_admin_cookie: flag });
        }
        return json({ victim: "loaded the legitimate script", note: "nothing suspicious happened" });
      }
      return json({ endpoints: ["GET /page?cb=", "POST /visit?cb="] });
    },
  },
  {
    id: "x06",
    title: "Hash Length Extension",
    category: "Crypto / Cookies",
    flag: "CTF{l3ngth_3xt3ns10n_n0_s3cr3t_n33d3d}",
    handler: ({ url, rest }, flag) => {
      const p = rest.join("/");
      if (p === "login") {
        const data = Buffer.from("user=guest&admin=0");
        return json({ data: data.toString(), sig: x06Sig(data), scheme: "sha256(secret || data), secret is 16 bytes" });
      }
      if (p === "admin") {
        const raw = url.search.replace(/^\?/, "").split("&");
        const dRaw = raw.find((x) => x.startsWith("data="))?.slice(5);
        const sig = raw.find((x) => x.startsWith("sig="))?.slice(4) ?? "";
        if (dRaw === undefined) return json({ usage: "GET /admin?data=<percent-encoded>&sig=<hex>" }, 400);
        const data = pctDecode(dRaw);
        if (!safeEqual(x06Sig(data), sig.toLowerCase())) return json({ error: "Invalid signature" }, 401);
        const params = new Map<string, string>();
        for (const pair of data.toString("latin1").split("&")) {
          const i = pair.indexOf("=");
          if (i > 0) params.set(pair.slice(0, i), pair.slice(i + 1)); // last one wins
        }
        return params.get("admin") === "1" ? json({ flag }) : json({ error: "Admins only", parsed: Object.fromEntries(params) }, 403);
      }
      return json({ endpoints: ["GET /login", "GET /admin?data=&sig="] });
    },
  },
  {
    id: "x07",
    title: "OAuth Redirect Theft",
    category: "Open Redirect / OAuth",
    flag: "CTF{0p3n_r3d1r3ct_0auth_c0d3_th3ft}",
    handler: async ({ req, url, method, rest }, flag) => {
      // Codes and logs are per sid, so one player's stolen code never shows up for another.
      const adminCodes = store("x07Codes", () => new Map<string, string>());
      const logs = store("x07Logs", () => new Map<string, string[]>());
      const p = rest.join("/");
      if (p === "authorize") {
        const ru = url.searchParams.get("redirect_uri");
        if (!ru) return json({ error: "redirect_uri required" }, 400);
        if (!ru.startsWith(X07_ALLOWED_PREFIX)) return json({ error: "redirect_uri not allowed" }, 400);
        const code = "usr-" + randomHex(6);
        return new Response(null, { status: 302, headers: { Location: ru + (ru.includes("?") ? "&" : "?") + "code=" + code } });
      }
      const sid = url.searchParams.get("sid") ?? "";
      const needsSid = p === "report" || p === "logs" || p === "token";
      if (needsSid && !/^[A-Za-z0-9_-]{1,40}$/.test(sid)) {
        return json({ error: "Add ?sid=<yourname> to /report, /logs and /token" }, 400);
      }
      if (adminCodes.size > 2000) adminCodes.clear();
      let adminCode = adminCodes.get(sid);
      if (needsSid && !adminCode) {
        adminCode = "adm-" + randomHex(12);
        adminCodes.set(sid, adminCode);
      }
      if (p === "report" && method === "POST") {
        let body: { url?: unknown };
        try {
          body = await req.json();
        } catch {
          return json({ error: "Invalid JSON" }, 400);
        }
        let u: URL;
        try {
          u = new URL(String(body.url));
        } catch {
          return json({ error: "Invalid url" }, 400);
        }
        if (!u.pathname.endsWith("/api/lab/x07/authorize")) return json({ error: "Bot only opens /authorize links" }, 400);
        const ru = u.searchParams.get("redirect_uri");
        if (!ru || !ru.startsWith(X07_ALLOWED_PREFIX)) return json({ error: "redirect_uri rejected by the authorization server" }, 400);
        let dest: URL;
        try {
          dest = new URL(ru + (ru.includes("?") ? "&" : "?") + "code=" + adminCode);
        } catch {
          return json({ error: "Bot could not follow the redirect" }, 400);
        }
        if (dest.hostname !== "app.lab.internal") {
          if (logs.size > 2000) logs.clear();
          const key = `${sid} ${dest.hostname}`;
          const l = logs.get(key) ?? [];
          l.push(`GET ${dest.pathname}${dest.search}`);
          logs.set(key, l.slice(-50));
        }
        return json({ bot: "admin visited the link", followed_redirect_to_host: dest.hostname });
      }
      if (p === "logs") {
        const host = url.searchParams.get("host") ?? "";
        return json({ host, requests: logs.get(`${sid} ${host.toLowerCase()}`) ?? [] });
      }
      if (p === "token") {
        const code = url.searchParams.get("code") ?? "";
        return adminCode && safeEqual(code, adminCode)
          ? json({ access_token_for: "admin", flag })
          : json({ error: "invalid_grant" }, 400);
      }
      return json({
        endpoints: ["GET /authorize?redirect_uri=", "POST /report?sid= {url}", "GET /logs?sid=&host=", "GET /token?sid=&code="],
        allowed_redirect_prefix: X07_ALLOWED_PREFIX,
      });
    },
  },
  {
    id: "x08",
    title: "SSRF via Redirect",
    category: "SSRF",
    flag: "CTF{ssrf_f0ll0w_r3d1r3ct_t0_1nt3rn4l}",
    handler: async ({ req, url, rest }, flag) => {
      const p = rest.join("/");
      if (p === "internal/flag") {
        return req.headers.get("x-lab-internal") === INTERNAL_TOKEN
          ? json({ flag })
          : json({ error: "Internal service: only reachable by the server fetcher" }, 403);
      }
      if (p === "public/redirect") {
        const to = url.searchParams.get("to");
        if (!to) return json({ usage: "?to=<url-or-path>" }, 400);
        return new Response(null, { status: 302, headers: { Location: to } });
      }
      if (p === "public/hello") return text("hello from the public area\n");
      if (p === "fetch") {
        const target = url.searchParams.get("url");
        if (!target) return json({ usage: "GET /api/lab/x08/fetch?url=http://127.0.0.1:<port>/api/lab/x08/public/hello" }, 400);
        const r = await labFetch(target, { firstPrefix: "/api/lab/x08/public/", hopPrefix: "/api/lab/x08/", followRedirects: true, maxHops: 3 });
        return r.ok ? json({ status: r.status, chain: r.chain, body: r.body }) : json({ error: r.error }, r.status);
      }
      return json({ app_port: process.env.PORT ?? "3000", endpoints: ["GET /api/lab/x08/fetch?url=", "GET /api/lab/x08/public/hello"] });
    },
  },
  {
    id: "x09",
    title: "WAF Bypass",
    category: "WAF / Content-Type",
    flag: "CTF{w4f_n3v3r_s33s_wh4t_b4ck3nd_s33s}",
    handler: async ({ req, method, rest }, flag) => {
      if (rest.join("/") !== "search" || method !== "POST") {
        return json({
          usage: "POST /api/lab/x09/search with q=<term>. Accepts json, urlencoded, multipart.",
          note: "The flag document is indexed under the term __flag__. Our WAF does not like that word.",
        });
      }
      const ct = (req.headers.get("content-type") ?? "").toLowerCase();
      let q: string | null = null;
      try {
        if (ct.includes("application/json") || ct.includes("application/x-www-form-urlencoded")) {
          const raw = await req.text();
          if (raw.toLowerCase().includes("__flag__")) return json({ error: "WAF: forbidden keyword" }, 403);
          if (ct.includes("application/json")) {
            const b = JSON.parse(raw);
            q = typeof b?.q === "string" ? b.q : null;
          } else {
            q = new URLSearchParams(raw).get("q");
          }
        } else if (ct.includes("multipart/form-data")) {
          const v = (await req.formData()).get("q");
          q = typeof v === "string" ? v : null;
        } else {
          return json({ error: "Unsupported Content-Type" }, 415);
        }
      } catch {
        return json({ error: "Malformed body" }, 400);
      }
      if (q === "__flag__") return json({ result: flag });
      return json({ result: `no documents match ${JSON.stringify(q)}` });
    },
  },
  {
    id: "x10",
    title: "Final Boss: kid Traversal",
    category: "Recon + JWT chain",
    flag: "CTF{k1d_p4th_tr4v3rs4l_h4s_n0_m3rcy}",
    handler: ({ req, method, rest }, flag) => {
      const k1 = store("x10K1", () => randomHex(24));
      const keyFs: Record<string, string> = { "/app/keys/k1": k1, "/dev/null": "" };
      const p = rest.join("/");
      if (p === "") return json({ message: "Final boss. Good recon wins.", start: "/api/lab/x10/.well-known/security.txt" });
      if (p === ".well-known/security.txt") {
        return text("Contact: security@lab.internal\nPolicy: /api/lab/x10/api-docs\n");
      }
      if (p === "api-docs") {
        return text(
          "POST /api/lab/x10/token   header 'X-Api-Key: dev-4f9a1c77'  -> JWT (HS256, kid selects the signing key)\n" +
            "GET  /api/lab/x10/admin   header 'Authorization: Bearer <jwt>' (role=admin only)\n",
        );
      }
      if (p === "token") {
        if (method !== "POST") return json({ error: "POST only" }, 405);
        if (req.headers.get("x-api-key") !== "dev-4f9a1c77") return json({ error: "invalid api key" }, 401);
        return json({ token: signHS256({ alg: "HS256", typ: "JWT", kid: "k1" }, { sub: "dev", role: "user" }, k1) });
      }
      if (p === "admin") {
        const t = bearer(req);
        const jwt = t ? parseJwt(t) : null;
        if (!jwt) return json({ error: "Send 'Authorization: Bearer <jwt>'" }, 401);
        if (jwt.header.alg !== "HS256") return json({ error: "Only HS256" }, 401);
        const kid = String(jwt.header.kid ?? "");
        const keyPath = path.posix.join("/app/keys", kid); // BUG: kid is not validated
        if (!Object.prototype.hasOwnProperty.call(keyFs, keyPath)) return json({ error: "unknown key", looked_up: keyPath }, 401);
        if (!safeEqual(hs256(jwt.signingInput, keyFs[keyPath]), jwt.signature)) return json({ error: "Bad signature" }, 401);
        return jwt.payload.role === "admin" ? json({ flag }) : json({ error: "Admins only" }, 403);
      }
      return text("Not found\n", 404);
    },
  },
];
