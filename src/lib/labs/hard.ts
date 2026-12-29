import path from "node:path";
import type { ChallengeDef } from "./types";
import {
  INTERNAL_TOKEN,
  bearer,
  hs256,
  json,
  labFetch,
  parseCookies,
  parseJwt,
  randomHex,
  safeEqual,
  signHS256,
  sleep,
  store,
  text,
} from "./util";

const h01Secret = () => store("h01Secret", () => randomHex(24));
const H02_SECRET = "sunshine";

const VFS: Record<string, string> = {
  "/app/public/readme.txt": "Welcome to the file viewer. Try about.txt\n",
  "/app/public/about.txt": "Public files live in /app/public. The flag lives in /app/secret.\n",
  "/app/secret/flag.txt": "", // filled per-request
  "/etc/hostname": "lab-h07\n",
};

function intervalSid(sid: string | null): string | null {
  return sid && /^[A-Za-z0-9_-]{1,40}$/.test(sid) ? sid : null;
}

export const hard: ChallengeDef[] = [
  {
    id: "h01",
    title: "JWT: Trust Issues",
    category: "JWT",
    flag: "CTF{jwt_alg_n0n3_1s_d4ng3r0us}",
    handler: ({ req, rest }, flag) => {
      const p = rest.join("/");
      if (p === "login") {
        const token = signHS256({ alg: "HS256", typ: "JWT" }, { sub: "guest", role: "user" }, h01Secret());
        return json({ token });
      }
      if (p === "admin") {
        const t = bearer(req);
        const jwt = t ? parseJwt(t) : null;
        if (!jwt) return json({ error: "Send 'Authorization: Bearer <jwt>'" }, 401);
        const alg = String(jwt.header.alg ?? "");
        let ok = false;
        if (alg.toLowerCase() === "none") ok = true;
        else if (alg === "HS256") ok = safeEqual(hs256(jwt.signingInput, h01Secret()), jwt.signature);
        else return json({ error: `Unsupported alg ${alg}` }, 401);
        if (!ok) return json({ error: "Bad signature" }, 401);
        return jwt.payload.role === "admin" ? json({ flag }) : json({ error: "Admins only", role: jwt.payload.role }, 403);
      }
      return json({ endpoints: ["/api/lab/h01/login", "/api/lab/h01/admin"] });
    },
  },
  {
    id: "h02",
    title: "JWT: Weak Secret",
    category: "JWT",
    flag: "CTF{w34k_hm4c_s3cr3ts_g3t_cr4ck3d}",
    handler: ({ req, rest }, flag) => {
      const p = rest.join("/");
      if (p === "login") {
        return json({ token: signHS256({ alg: "HS256", typ: "JWT" }, { sub: "guest", role: "user" }, H02_SECRET) });
      }
      if (p === "admin") {
        const t = bearer(req);
        const jwt = t ? parseJwt(t) : null;
        if (!jwt) return json({ error: "Send 'Authorization: Bearer <jwt>'" }, 401);
        if (jwt.header.alg !== "HS256") return json({ error: "Only HS256 accepted" }, 401);
        if (!safeEqual(hs256(jwt.signingInput, H02_SECRET), jwt.signature)) return json({ error: "Bad signature" }, 401);
        return jwt.payload.role === "admin" ? json({ flag }) : json({ error: "Admins only" }, 403);
      }
      return json({ endpoints: ["/api/lab/h02/login", "/api/lab/h02/admin"] });
    },
  },
  {
    id: "h03",
    title: "Virtual Host",
    category: "Host Header",
    flag: "CTF{h0st_h34d3r_v1rtu4l_h0st}",
    handler: ({ req }, flag) => {
      const norm = (v: string | null) => (v ?? "").toLowerCase().split(":")[0].trim();
      const host = norm(req.headers.get("host"));
      const xfh = norm(req.headers.get("x-forwarded-host"));
      if (host === "admin.lab.internal" || xfh === "admin.lab.internal") return json({ vhost: "admin.lab.internal", flag });
      return json(
        { vhost: host, message: "Public site. The admin panel lives on another virtual host." },
        200,
        { "X-Served-By": "www.lab.internal" },
      );
    },
  },
  {
    id: "h04",
    title: "Mass Assignment",
    category: "API Logic",
    flag: "CTF{m4ss_4ss1gnm3nt_pwn3d}",
    handler: async ({ req, method, rest }, flag) => {
      const users = store("h04Users", () => new Map<string, Record<string, unknown>>());
      const p = rest.join("/");
      if (p === "register") {
        if (method !== "POST") return json({ usage: 'POST JSON {"username","password"}' }, 405);
        let body: Record<string, unknown>;
        try {
          body = await req.json();
        } catch {
          return json({ error: "Invalid JSON" }, 400);
        }
        if (typeof body !== "object" || body === null || typeof body.username !== "string" || typeof body.password !== "string") {
          return json({ error: "username and password are required strings" }, 400);
        }
        if (users.size > 5000) users.clear();
        const token = randomHex(12);
        const user = { id: users.size + 1, role: "user", ...body };
        users.set(token, user);
        const { password: _pw, ...safe } = user as Record<string, unknown>;
        void _pw;
        return json({ token, user: safe }, 201);
      }
      if (p === "flag") {
        const u = users.get(req.headers.get("x-token") ?? "");
        if (!u) return json({ error: "Send your token in X-Token" }, 401);
        return u.role === "admin" ? json({ flag }) : json({ error: "Admins only", your_role: u.role }, 403);
      }
      return json({ endpoints: ["POST /api/lab/h04/register", "GET /api/lab/h04/flag"] });
    },
  },
  {
    id: "h05",
    title: "IDOR",
    category: "Access Control",
    flag: "CTF{1d0r_4cc3ss_c0ntr0l_f41l}",
    handler: async ({ req, method, rest }, flag) => {
      const p = rest.join("/");
      if (p === "login") {
        if (method !== "POST") return json({ usage: "POST /api/lab/h05/login" }, 405);
        const uid = 1000 + Math.floor(Math.random() * 9000);
        return json({ message: "Logged in", profile: `/api/lab/h05/profile/${uid}` }, 200, {
          "Set-Cookie": `uid=${uid}; Path=/api/lab/h05`,
        });
      }
      if (rest[0] === "profile" && rest[1]) {
        if (!parseCookies(req)["uid"]) return json({ error: "Login first" }, 401);
        const id = Number(rest[1]);
        if (id === 1) return json({ id: 1, username: "admin", private_note: flag });
        return json({ id, username: `user${id}`, private_note: "nothing here" });
      }
      return json({ endpoints: ["POST /api/lab/h05/login", "GET /api/lab/h05/profile/<id>"] });
    },
  },
  {
    id: "h06",
    title: "Parameter Pollution",
    category: "HTTP Parameter Pollution",
    flag: "CTF{hpp_f1rst_v5_l4st_w1ns}",
    handler: ({ url }, flag) => {
      const all = url.searchParams.getAll("amount").map(Number);
      const to = url.searchParams.get("to");
      if (!to || all.length === 0 || all.some((n) => !Number.isFinite(n))) {
        return json({ usage: "GET /api/lab/h06?to=bob&amount=50", limit_per_transfer: 100 });
      }
      const validated = all[0]; // validation layer reads the FIRST value
      const processed = all[all.length - 1]; // payment layer reads the LAST value
      if (validated > 100) return json({ error: "Limit exceeded: max 100 per transfer", validated }, 403);
      if (processed > 1000) return json({ transferred: processed, to, message: "Whale transfer!", flag });
      return json({ transferred: processed, to, note: "Transfers over 1000 earn a reward." });
    },
  },
  {
    id: "h07",
    title: "Path Traversal",
    category: "Path Traversal",
    flag: "CTF{n0n_r3curs1v3_s4n1t1z3r}",
    handler: ({ url }, flag) => {
      const file = url.searchParams.get("file");
      if (!file) return json({ usage: "GET /api/lab/h07?file=readme.txt" });
      const cleaned = file.replace("../", ""); // BUG: replaces only the first occurrence, non-recursive
      const full = path.posix.normalize("/app/public/" + cleaned);
      const fs: Record<string, string> = { ...VFS, "/app/secret/flag.txt": flag + "\n" };
      if (Object.prototype.hasOwnProperty.call(fs, full)) return text(fs[full]);
      return json({ error: "No such file", resolved: full }, 404);
    },
  },
  {
    id: "h08",
    title: "SSRF: Blocklist",
    category: "SSRF",
    flag: "CTF{ssrf_bl0ckl1st_byp4ss3d}",
    handler: async ({ req, url, rest }, flag) => {
      const p = rest.join("/");
      if (p === "internal/flag") {
        return req.headers.get("x-lab-internal") === INTERNAL_TOKEN
          ? json({ flag })
          : json({ error: "Internal service: only reachable by the server fetcher" }, 403);
      }
      if (p === "fetch") {
        const target = url.searchParams.get("url");
        if (!target) return json({ usage: "GET /api/lab/h08/fetch?url=http://..." }, 400);
        const low = target.toLowerCase();
        if (low.includes("localhost") || low.includes("127.0.0.1")) {
          return json({ error: "Blocked: localhost/127.0.0.1 are not allowed" }, 403);
        }
        const r = await labFetch(target, { firstPrefix: "/api/lab/h08/", hopPrefix: "/api/lab/h08/", followRedirects: false });
        return r.ok ? json({ status: r.status, body: r.body }) : json({ error: r.error }, r.status);
      }
      return json({
        app_port: process.env.PORT ?? "3000",
        endpoints: ["GET /api/lab/h08/fetch?url=<http-url>"],
        note: "Internal service lives at /api/lab/h08/internal/flag",
      });
    },
  },
  {
    id: "h09",
    title: "Race Condition",
    category: "Race Condition",
    flag: "CTF{r4c3_c0nd1t10n_t0ct0u}",
    handler: async ({ url, method, rest }, flag) => {
      const sessions = store("h09", () => new Map<string, { balance: number; used: boolean }>());
      const sid = intervalSid(url.searchParams.get("sid"));
      const p = rest.join("/");
      if (!sid) return json({ usage: "Add ?sid=<yourname> to every call. POST /redeem, GET /balance, GET /flag" }, 400);
      if (sessions.size > 5000) sessions.clear();
      const s = sessions.get(sid) ?? { balance: 0, used: false };
      sessions.set(sid, s);
      if (p === "redeem") {
        if (method !== "POST") return json({ error: "POST only" }, 405);
        if (s.used) return json({ error: "Coupon already redeemed" }, 409);
        await sleep(150); // simulated DB latency between CHECK and USE
        s.balance += 100;
        s.used = true;
        return json({ redeemed: true, balance: s.balance });
      }
      if (p === "balance") return json({ balance: s.balance });
      if (p === "flag") return s.balance >= 500 ? json({ flag }) : json({ error: "Need 500 credits", balance: s.balance }, 402);
      return json({ endpoints: ["POST redeem", "GET balance", "GET flag"] });
    },
  },
  {
    id: "h10",
    title: "Double Decode",
    category: "URL Encoding",
    flag: "CTF{d0ubl3_3nc0d1ng_wAf_byp4ss}",
    handler: ({ rest }, flag) => {
      if (rest.length === 0) return json({ routes: ["/api/lab/h10/public", "/api/lab/h10/admin (blocked by WAF)"] });
      const rawSeg = rest[0];
      // WAF: inspects the path after ONE round of URL decoding
      let waf: string;
      try {
        waf = decodeURIComponent(rawSeg).toLowerCase();
      } catch {
        return json({ error: "Bad encoding" }, 400);
      }
      if (waf === "admin") return json({ error: "WAF: /admin is forbidden" }, 403);
      // Backend: decodes AGAIN before routing
      let seg: string;
      try {
        seg = decodeURIComponent(waf);
      } catch {
        return json({ error: "Bad encoding" }, 400);
      }
      if (seg === "admin") return json({ panel: "admin", flag });
      if (seg === "public") return json({ message: "hello" });
      return json({ error: "not found", route: seg }, 404);
    },
  },
];
