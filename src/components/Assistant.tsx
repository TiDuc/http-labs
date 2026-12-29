"use client";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";

type Turn = { role: "user" | "assistant"; content: string };

const QUICK = ["Give me a hint", "Explain the concept", "I'm stuck"];
const QUICK_GENERAL = ["How do I read a raw response?", "What are cookies?", "Explain status codes"];

// Chat history per challenge in sessionStorage (kept in memory if storage is blocked).
const memory: Record<string, Turn[]> = {};
function load(key: string): Turn[] {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const v = JSON.parse(raw);
      if (Array.isArray(v)) return v;
    }
  } catch {
    // ignore
  }
  return memory[key] ?? [];
}
function save(key: string, turns: Turn[]) {
  memory[key] = turns;
  try {
    sessionStorage.setItem(key, JSON.stringify(turns.slice(-30)));
  } catch {
    // ignore
  }
}

export default function Assistant() {
  const pathname = usePathname();
  const id = pathname.match(/^\/challenges\/([a-z]\d\d)$/)?.[1] ?? null;
  const key = `chat:${id ?? "general"}`;
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);

  // New page, new conversation. Storage is read after mount so server and client HTML match.
  useEffect(() => {
    abort.current?.abort();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync from storage outside React when the page changes
    setTurns(load(key));
    setError("");
  }, [key]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [turns, open]);

  useEffect(() => () => abort.current?.abort(), []);

  function reset() {
    abort.current?.abort();
    setTurns([]);
    save(key, []);
    setError("");
  }

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setError("");
    setDraft("");
    const history: Turn[] = [...turns, { role: "user", content: q }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setBusy(true);
    const ctrl = new AbortController();
    abort.current = ctrl;
    let answer = "";
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, messages: history }),
        signal: ctrl.signal,
      });
      if (!r.ok || !r.body) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error ?? "The assistant is unavailable. Try again.");
      }
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        answer += value;
        setTurns([...history, { role: "assistant", content: answer }]);
      }
      const final: Turn[] = [...history, { role: "assistant", content: answer.trim() || "…" }];
      setTurns(final);
      save(key, final);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setTurns(history.slice(0, -1));
      setDraft(q);
      setError(e instanceof Error ? e.message : "Connection lost. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-4 z-40 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-paper shadow-[0_4px_16px_rgba(23,26,33,0.18)] hover:bg-link sm:right-6 sm:bottom-6"
      >
        Assistant
      </button>
    );
  }

  return (
    <section
      aria-label="Assistant"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[75vh] flex-col border-t border-line bg-paper shadow-[0_8px_32px_rgba(23,26,33,0.16)] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:h-[min(560px,calc(100vh-3rem))] sm:w-[380px] sm:rounded-xl sm:border"
    >
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <h2 className="font-bold">Assistant</h2>
        {id && <span className="font-mono text-sm text-muted">{id}</span>}
        <div className="ml-auto flex items-center gap-4 text-sm text-muted">
          {turns.length > 0 && (
            <button type="button" onClick={reset} className="hover:text-ink">
              New chat
            </button>
          )}
          <button type="button" onClick={() => setOpen(false)} className="hover:text-ink" aria-label="Close assistant">
            Close
          </button>
        </div>
      </header>

      <div ref={list} className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-[14px] leading-relaxed">
        {turns.length === 0 && (
          <p className="text-muted">
            {id ? "Ask for a hint, a concept, or a bit of courage." : "Ask about any HTTP concept, header or tool."}
          </p>
        )}
        {turns.map((t, i) =>
          t.role === "user" ? (
            <p key={i} className="ml-8 rounded-lg bg-wash px-3 py-2 break-words whitespace-pre-wrap">
              {t.content}
            </p>
          ) : (
            <div key={i} className="mr-4 break-words">
              {t.content ? <Rich text={t.content} /> : <span className="text-muted">Thinking…</span>}
            </div>
          ),
        )}
      </div>

      <div className="border-t border-line px-3 py-3">
        {error && (
          <p role="alert" className="mb-2 px-1 text-sm text-bad">
            {error}
          </p>
        )}
        <div className="mb-2 flex flex-wrap gap-2">
          {(id ? QUICK : QUICK_GENERAL).map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => send(q)}
              className="rounded-full border border-line px-3 py-1 text-xs hover:border-muted disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
          className="flex items-end gap-2"
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(draft);
              }
            }}
            rows={2}
            maxLength={1500}
            placeholder="Ask anything…"
            aria-label="Message"
            className="min-h-[44px] flex-1 resize-none rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-link disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </div>
    </section>
  );
}

/** ```code blocks```, `inline code` and **bold**; never renders HTML from the model. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/```(?:[\w-]*\n)?/);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <pre key={i} className="my-2 overflow-x-auto rounded-lg bg-wash p-3 font-mono text-[12.5px] leading-relaxed">
            {part.replace(/\n$/, "")}
          </pre>
        ) : (
          <span key={i} className="whitespace-pre-wrap">
            {part.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((s, j) =>
              s.startsWith("`") && s.endsWith("`") && s.length > 2 ? (
                <code key={j} className="rounded bg-wash px-1 py-0.5 font-mono text-[12.5px]">
                  {s.slice(1, -1)}
                </code>
              ) : s.startsWith("**") && s.endsWith("**") && s.length > 4 ? (
                <strong key={j}>{s.slice(2, -2)}</strong>
              ) : (
                <Fragment key={j}>{s}</Fragment>
              ),
            )}
          </span>
        ),
      )}
    </>
  );
}
