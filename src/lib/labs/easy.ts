import type { ChallengeDef } from "./types";
import { html, json, parseCookies, text } from "./util";

export const easy: ChallengeDef[] = [
  {
    id: "e01",
    title: "Header Hunter",
    category: "Response Headers",
    flag: "CTF{h34d3rs_4r3_n0t_1nv1s1bl3}",
    handler: (_c, flag) =>
      json({ message: "Nothing to see in the body. Servers talk in headers too." }, 200, { "X-Flag": flag }),
  },
  {
    id: "e02",
    title: "Wrong Verb",
    category: "HTTP Methods",
    flag: "CTF{p0st_1s_th3_k3y}",
    handler: ({ method }, flag) =>
      method === "POST"
        ? json({ flag })
        : json({ error: "Method Not Allowed", you_used: method }, 405, { Allow: "POST" }),
  },
  {
    id: "e03",
    title: "Query Me",
    category: "Query String",
    flag: "CTF{qu3ry_str1ng_tr1ck}",
    handler: ({ url }, flag) => {
      const role = url.searchParams.get("role") ?? "guest";
      return role === "admin"
        ? json({ role, flag })
        : json({ role, message: "Welcome, guest. Admins get a prize. Your role comes from the query string." }, 403);
    },
  },
  {
    id: "e04",
    title: "Cookie Jar",
    category: "Cookies",
    flag: "CTF{c00k13s_4r3_cl13nt_s1d3}",
    handler: ({ req }, flag) => {
      const role = parseCookies(req)["role"];
      if (role === "admin") return json({ flag });
      return json({ message: "You are a guest. The server remembers you with a cookie." }, 403, {
        "Set-Cookie": "role=guest; Path=/api/lab/e04",
      });
    },
  },
  {
    id: "e05",
    title: "Browser Check",
    category: "User-Agent",
    flag: "CTF{us3r_4g3nt_sp00f1ng}",
    handler: ({ req }, flag) => {
      const ua = req.headers.get("user-agent") ?? "";
      return ua.includes("CTFBrowser/1.0")
        ? json({ flag })
        : json({ error: "Unsupported browser", your_user_agent: ua, required: "CTFBrowser/1.0" }, 403);
    },
  },
  {
    id: "e06",
    title: "Referral Only",
    category: "Referer",
    flag: "CTF{r3f3r3r_1s_n0t_s3cur1ty}",
    handler: ({ req }, flag) => {
      const ref = req.headers.get("referer") ?? "";
      return ref.startsWith("https://ctf.internal/portal")
        ? json({ flag })
        : json({ error: "Access only through https://ctf.internal/portal", your_referer: ref || null }, 403);
    },
  },
  {
    id: "e07",
    title: "Form Submit",
    category: "POST Body",
    flag: "CTF{f0rm_d4t4_p0st3d}",
    handler: async ({ req, method }, flag) => {
      if (method === "POST") {
        const p = new URLSearchParams(await req.text());
        if (p.get("action") === "unlock" && p.get("code") === "1337") return json({ flag });
        return json({ error: "Wrong action or code" }, 403);
      }
      return html(`<!doctype html><html><body>
<h1>Vault</h1>
<p>Submit the form with the correct unlock code.</p>
<!-- TODO remove before prod: unlock code is 1337 -->
<form method="POST"><input name="action" value="unlock"><input name="code"><button>Go</button></form>
</body></html>`);
    },
  },
  {
    id: "e08",
    title: "Redirect Trail",
    category: "Redirects",
    flag: "CTF{r3d1r3ct_tr41l_f0und}",
    handler: ({ rest }, flag) => {
      const parts = [flag.slice(0, 9), flag.slice(9, 18), flag.slice(18)];
      const step = rest[0] ?? "";
      if (step === "") {
        return new Response(null, {
          status: 302,
          headers: { Location: "/api/lab/e08/b", "X-Flag-Part": `1/3 ${parts[0]}` },
        });
      }
      if (step === "b") {
        return new Response(null, {
          status: 302,
          headers: { Location: "/api/lab/e08/c", "X-Flag-Part": `2/3 ${parts[1]}` },
        });
      }
      if (step === "c") {
        return text("End of the trail.\n", 200, { "X-Flag-Part": `3/3 ${parts[2]}` });
      }
      return text("Not found\n", 404);
    },
  },
  {
    id: "e09",
    title: "Robots Rule",
    category: "Recon",
    flag: "CTF{d0nt_h1d3_s3cr3ts_1n_r0b0ts}",
    handler: ({ rest }, flag) => {
      const p = rest.join("/");
      if (p === "") return text("Public site. Crawlers: be polite and read the standard file.\n");
      if (p === "robots.txt") {
        return text("User-agent: *\nDisallow: /api/lab/e09/s3cr3t-4dm1n-p4n3l\n");
      }
      if (p === "s3cr3t-4dm1n-p4n3l") return json({ panel: "admin", flag });
      return text("Not found\n", 404);
    },
  },
  {
    id: "e10",
    title: "Language Barrier",
    category: "Content Negotiation",
    flag: "CTF{4cc3pt_l4ngu4g3_vi3t}",
    handler: ({ req }, flag) => {
      const al = (req.headers.get("accept-language") ?? "").toLowerCase().trim();
      return al.startsWith("vi")
        ? json({ message: "Xin chào!", flag })
        : json({ error: "This service only speaks Vietnamese", your_accept_language: al || null }, 406);
    },
  },
];
