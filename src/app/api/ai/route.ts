import { AI_MAX_CHARS, AI_MAX_TURNS, aiEnabled, streamAnswer, type ChatTurn } from "@/lib/ai";
import { currentUser } from "@/lib/auth";
import { getChallenge } from "@/lib/labs";
import { allow } from "@/lib/rate-limit";
import { getProgress } from "@/lib/scoreboard";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => Response.json({ error }, { status });

function parseTurns(raw: unknown): ChatTurn[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const turns: ChatTurn[] = [];
  for (const t of raw.slice(-AI_MAX_TURNS)) {
    if (!t || (t.role !== "user" && t.role !== "assistant") || typeof t.content !== "string") return null;
    const content = t.content.trim().slice(0, AI_MAX_CHARS);
    if (content) turns.push({ role: t.role, content });
  }
  // The provider expects the conversation to start with the player and end with a question.
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns.length && turns[turns.length - 1].role === "user" ? turns : null;
}

export async function POST(req: Request) {
  if (!aiEnabled()) return fail("AI assistant is not configured", 503);
  const user = await currentUser();
  if (!user) return fail("Log in to ask the assistant", 401);
  if (!allow(`ai:${user.id}`, 8, 60_000) || !allow(`ai-hour:${user.id}`, 60, 3_600_000)) {
    return fail("Too many questions. Take a short break and try again.", 429);
  }
  if (!allow("ai-global", 2000, 86_400_000)) return fail("The assistant is resting for today.", 429);

  let body: { id?: unknown; messages?: unknown };
  try {
    body = await req.json();
  } catch {
    return fail("Invalid JSON", 400);
  }
  // No id = general HTTP questions from pages outside a challenge.
  const ch = typeof body.id === "string" ? (getChallenge(body.id) ?? null) : null;
  if (typeof body.id === "string" && !ch) return fail("Unknown challenge", 404);
  const turns = parseTurns(body.messages);
  if (!turns) return fail("Ask a question first", 400);

  const solved = ch ? ((await getProgress(user.username))?.solved.has(ch.id) ?? false) : false;
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        let any = false;
        for await (const delta of streamAnswer(ch, solved, turns, req.signal)) {
          any = true;
          controller.enqueue(enc.encode(delta));
        }
        if (!any) controller.enqueue(enc.encode("(No answer. Try asking again.)"));
      } catch (e) {
        if (!req.signal.aborted) {
          console.error("[ai]", e instanceof Error ? e.message : e);
          controller.enqueue(enc.encode("\n\n(The assistant is unavailable right now. Try again later.)"));
        }
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
