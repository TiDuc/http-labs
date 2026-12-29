import type { ChallengeDef } from "./types";
import { json, parseCookies, text } from "./util";

const FILE_SIZE = 6000;
const FLAG_OFFSET = 4096;
function buildFile(flag: string): string {
  const filler = "0123456789abcdef";
  let s = "";
  while (s.length < FILE_SIZE) s += filler;
  s = s.slice(0, FILE_SIZE);
  return s.slice(0, FLAG_OFFSET) + flag + s.slice(FLAG_OFFSET + flag.length);
}

export const medium: ChallengeDef[] = [
  {
    id: "m01",
    title: "API Key Please",
    category: "Custom Headers",
    flag: "CTF{cu5t0m_h34d3r_4uth}",
    handler: ({ req, rest }, flag) => {
      const p = rest.join("/");
      if (p === "") return json({ message: "Internal API v1", docs: "/api/lab/m01/docs" });
      if (p === "docs") {
        return text("GET /api/lab/m01/secret\nAuth: send header 'X-Api-Key: lab-7f3a9c'\n");
      }
      if (p === "secret") {
        return req.headers.get("x-api-key") === "lab-7f3a9c"
          ? json({ flag })
          : json({ error: "Missing or invalid X-Api-Key" }, 401);
      }
      return text("Not found\n", 404);
    },
  },
  {
    id: "m02",
    title: "PIN Cracker",
    category: "JSON API / Brute force",
    flag: "CTF{brut3_f0rc3_th3_p1n}",
    handler: async ({ req, method }, flag) => {
      if (method !== "POST") {
        return json({ usage: "POST JSON {user, pin}", note: "Only admin can log in. PINs are 3 digits." }, 405, { Allow: "POST" });
      }
      if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
        return json({ error: "Content-Type must be application/json" }, 415);
      }
      let body: { user?: unknown; pin?: unknown };
      try {
        body = await req.json();
      } catch {
        return json({ error: "Invalid JSON" }, 400);
      }
      if (body.user === "admin" && body.pin === "731") return json({ flag });
      return json({ error: "Invalid credentials" }, 401);
    },
  },
  {
    id: "m03",
    title: "Method Override",
    category: "HTTP Methods",
    flag: "CTF{m3th0d_0v3rr1d3_byp4ss}",
    handler: ({ req, method, rest }, flag) => {
      if (rest.join("/") !== "resource") return json({ resource: "/api/lab/m03/resource", note: "DELETE is the dangerous one" });
      if (method === "DELETE") return json({ error: "Blocked by WAF: DELETE is not allowed" }, 403);
      const ov = (req.headers.get("x-http-method-override") ?? req.headers.get("x-method-override") ?? "").toUpperCase();
      if (method === "POST" && ov === "DELETE") return json({ deleted: true, flag });
      return json({ resource: "exists", hint: "Only DELETE removes it" });
    },
  },
  {
    id: "m04",
    title: "Trusted Proxy",
    category: "X-Forwarded-For",
    flag: "CTF{x_f0rw4rd3d_f0r_sp00f}",
    handler: ({ req }, flag) => {
      const xff = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
      const real = req.headers.get("x-real-ip") ?? "";
      if (xff === "127.0.0.1" || real === "127.0.0.1") return json({ flag });
      return json({ error: "Admin panel is localhost only", seen_client_ip: xff || real || "unknown" }, 403);
    },
  },
  {
    id: "m05",
    title: "Basic Trouble",
    category: "HTTP Basic Auth",
    flag: "CTF{b4s1c_4uth_l34k3d}",
    handler: ({ req, rest }, flag) => {
      const p = rest.join("/");
      if (p === "backup.txt") return text("# old deploy notes\nadmin panel basic-auth -> admin:Winter2024!\n");
      const auth = req.headers.get("authorization") ?? "";
      const m = /^Basic\s+(.+)$/i.exec(auth);
      const creds = m ? Buffer.from(m[1], "base64").toString("utf8") : "";
      if (creds === "admin:Winter2024!") return json({ flag });
      return json({ error: "Authentication required" }, 401, {
        "WWW-Authenticate": 'Basic realm="lab-m05"',
        "X-Ops-Note": "deploy notes archived as a .txt backup",
      });
    },
  },
  {
    id: "m06",
    title: "Forged Session",
    category: "Cookies / Encoding",
    flag: "CTF{unsign3d_s3ss10n_c00k13}",
    handler: ({ req }, flag) => {
      const c = parseCookies(req)["session"];
      if (!c) {
        const init = Buffer.from(JSON.stringify({ user: "guest", admin: false })).toString("base64");
        return json({ message: "New session issued" }, 200, { "Set-Cookie": `session=${init}; Path=/api/lab/m06` });
      }
      try {
        const s = JSON.parse(Buffer.from(decodeURIComponent(c), "base64").toString("utf8"));
        if (s && s.admin === true) return json({ user: s.user, flag });
        return json({ user: s?.user, admin: false, message: "Not admin" }, 403);
      } catch {
        return json({ error: "Corrupt session" }, 400);
      }
    },
  },
  {
    id: "m07",
    title: "Magic Content-Type",
    category: "Content-Type",
    flag: "CTF{c0nt3nt_typ3_m4tt3rs}",
    handler: async ({ req, method }, flag) => {
      if (method !== "POST") return json({ error: "POST only" }, 405, { Allow: "POST" });
      const ct = (req.headers.get("content-type") ?? "").toLowerCase();
      if (!ct.startsWith("application/x-ctf-secret")) {
        return json({ error: "Unsupported Media Type", your_type: ct || null }, 415, {
          "Accept-Post": "application/x-ctf-secret",
        });
      }
      const body = (await req.text()).trim();
      return body === "open-sesame" ? json({ flag }) : json({ error: "That is not the magic phrase. Ali Baba knew it." }, 403);
    },
  },
  {
    id: "m08",
    title: "Range Rider",
    category: "Range Requests",
    flag: "CTF{r4ng3_r3qu3sts_r0ck}",
    handler: ({ req }, flag) => {
      const file = buildFile(flag);
      const range = req.headers.get("range");
      const base = { "Accept-Ranges": "bytes", "X-File-Size": String(file.length) };
      if (!range) return text(file.slice(0, 64), 200, { ...base, "X-Note": "Preview only. Use Range." });
      const m = /^bytes=(\d+)-(\d*)$/.exec(range.trim());
      if (!m) return text("Invalid Range\n", 416, { ...base, "Content-Range": `bytes */${file.length}` });
      const start = parseInt(m[1], 10);
      let end = m[2] === "" ? start + 199 : parseInt(m[2], 10);
      if (start >= file.length || end < start) return text("Range Not Satisfiable\n", 416, { ...base, "Content-Range": `bytes */${file.length}` });
      end = Math.min(end, file.length - 1, start + 299);
      return text(file.slice(start, end + 1), 206, { ...base, "Content-Range": `bytes ${start}-${end}/${file.length}` });
    },
  },
  {
    id: "m09",
    title: "Origin Story",
    category: "CORS / OPTIONS",
    flag: "CTF{c0rs_0r1g1n_sp00f}",
    handler: ({ req, method }, flag) => {
      const trusted = "https://admin.ctf-internal.local";
      if (method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": trusted,
            "Access-Control-Allow-Methods": "GET, OPTIONS",
            Vary: "Origin",
          },
        });
      }
      const origin = req.headers.get("origin");
      if (origin === trusted) return json({ flag }, 200, { "Access-Control-Allow-Origin": trusted });
      return json({ error: "Origin not allowed. Only our admin origin may read this.", your_origin: origin }, 403, {
        Vary: "Origin",
      });
    },
  },
  {
    id: "m10",
    title: "ETag Lock",
    category: "Conditional Requests",
    flag: "CTF{3t4g_1f_m4tch_0pt1m1st1c}",
    handler: ({ req, method }, flag) => {
      const etag = '"rev-9c41e7a2"';
      if (method === "GET") return json({ doc: "Quarterly report v7", note: "PUT to update" }, 200, { ETag: etag });
      if (method === "PUT") {
        const im = req.headers.get("if-match");
        if (!im) return json({ error: "Precondition Required: send If-Match" }, 428);
        if (im !== etag) return json({ error: "Precondition Failed: stale revision" }, 412);
        return json({ updated: true, flag });
      }
      return json({ error: "Use GET or PUT" }, 405, { Allow: "GET, PUT" });
    },
  },
];
