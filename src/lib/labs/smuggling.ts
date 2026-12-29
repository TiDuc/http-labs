/**
 * In-process simulation of a Frontend (proxy) + Backend pair that disagree on where a
 * request body ends. No sockets are involved: the "connection" is the raw text you POST.
 * Bytes are modelled as latin1 chars; LF is normalised to CRLF before parsing.
 */
export type Rule = "CL" | "TE";

interface ParsedReq {
  method: string;
  path: string;
  headers: Record<string, string>;
  raw: string;
}
type ParseResult = { ok: true; req: ParsedReq; end: number } | { ok: false; error: string };

function fail(error: string): ParseResult {
  return { ok: false, error };
}

export function parseOne(buf: string, rule: Rule): ParseResult {
  const he = buf.indexOf("\r\n\r\n");
  if (he < 0) return fail("incomplete request headers (no blank line terminating the header block)");
  const lines = buf.slice(0, he).split("\r\n");
  const m = /^([A-Z]+) (\S+) HTTP\/1\.[01]$/.exec(lines[0]);
  if (!m) return fail(`bad request line: ${JSON.stringify(lines[0].slice(0, 60))}`);
  const headers: Record<string, string> = {};
  for (const l of lines.slice(1)) {
    const i = l.indexOf(":");
    if (i <= 0) return fail(`bad header line: ${JSON.stringify(l.slice(0, 60))}`);
    headers[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim();
  }
  let pos = he + 4;
  const te = (headers["transfer-encoding"] ?? "").toLowerCase();
  if (rule === "TE" && te.includes("chunked")) {
    for (;;) {
      const le = buf.indexOf("\r\n", pos);
      if (le < 0) return fail("chunked: truncated chunk-size line");
      const sizeStr = buf.slice(pos, le).trim();
      if (!/^[0-9a-fA-F]+$/.test(sizeStr)) return fail(`chunked: invalid chunk size ${JSON.stringify(sizeStr.slice(0, 20))}`);
      const size = parseInt(sizeStr, 16);
      pos = le + 2;
      if (size === 0) {
        if (buf.startsWith("\r\n", pos)) {
          pos += 2;
          break;
        }
        return fail("chunked: missing final CRLF after the 0-size chunk");
      }
      if (buf.length < pos + size + 2) return fail("chunked: chunk shorter than its declared size");
      pos += size;
      if (buf.slice(pos, pos + 2) !== "\r\n") return fail("chunked: chunk data not terminated by CRLF");
      pos += 2;
    }
  } else {
    const cl = headers["content-length"];
    if (cl !== undefined) {
      if (!/^\d+$/.test(cl)) return fail("invalid Content-Length");
      const n = parseInt(cl, 10);
      if (buf.length < pos + n) {
        return fail(`body shorter than Content-Length (${n} declared, ${buf.length - pos} available)`);
      }
      pos += n;
    }
  }
  return { ok: true, req: { method: m[1], path: m[2], headers, raw: buf.slice(0, pos) }, end: pos };
}

function httpResponse(status: number, reason: string, body: string): string {
  return `HTTP/1.1 ${status} ${reason}\r\nContent-Length: ${body.length}\r\n\r\n${body}`;
}

export interface SimResult {
  trace: string[];
  responses: string[];
}

export function simulate(raw: string, front: Rule, back: Rule, flag: string): SimResult {
  const trace: string[] = [];
  const input = raw.replace(/\r?\n/g, "\r\n");
  trace.push(`input: ${input.length} bytes after LF->CRLF normalisation`);

  // ---------------- Frontend ----------------
  const forwarded: string[] = [];
  let rest = input;
  let guard = 0;
  while (rest.trim() !== "" && guard++ < 10) {
    const r = parseOne(rest, front);
    if (!r.ok) {
      trace.push(`[frontend/${front}] 400 ${r.error}`);
      return { trace, responses: [httpResponse(400, "Bad Request", `frontend: ${r.error}`)] };
    }
    trace.push(`[frontend/${front}] request ${r.req.method} ${r.req.path} consumed ${r.end} bytes`);
    if (r.req.path.toLowerCase().startsWith("/admin")) {
      trace.push("[frontend] BLOCKED: /admin is internal-only");
      return { trace, responses: [httpResponse(403, "Forbidden", "frontend: /admin is internal-only")] };
    }
    forwarded.push(r.req.raw);
    rest = rest.slice(r.end);
  }

  // ---------------- Backend -----------------
  const stream = forwarded.join("");
  trace.push(`[frontend] forwarded ${stream.length} bytes to backend over ONE keep-alive connection`);
  const responses: string[] = [];
  rest = stream;
  guard = 0;
  while (rest.trim() !== "" && guard++ < 10) {
    const r = parseOne(rest, back);
    if (!r.ok) {
      trace.push(`[backend/${back}] 400 ${r.error}`);
      responses.push(httpResponse(400, "Bad Request", `backend: ${r.error}`));
      break;
    }
    trace.push(`[backend/${back}] request ${r.req.method} ${r.req.path} consumed ${r.end} bytes`);
    if (r.req.path === "/") responses.push(httpResponse(200, "OK", "Welcome to the public site."));
    else if (r.req.path.toLowerCase().startsWith("/admin")) {
      responses.push(httpResponse(200, "OK", `Internal admin panel. ${flag}`));
    } else responses.push(httpResponse(404, "Not Found", "not found"));
    rest = rest.slice(r.end);
  }
  return { trace, responses };
}
