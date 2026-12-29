"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function FlagForm({ id }: { id: string }) {
  const router = useRouter();
  const [flag, setFlag] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, flag }),
      });
      const d = await r.json();
      setMsg({ ok: !!d.correct, text: d.message ?? d.error ?? "Something went wrong" });
      if (d.correct) router.refresh();
    } catch {
      setMsg({ ok: false, text: "Network error. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="flag" className="mb-1.5 block text-sm text-muted">
        Flag
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="flag"
          value={flag}
          onChange={(e) => setFlag(e.target.value)}
          placeholder="CTF{...}"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-md border border-line px-3 py-2.5 font-mono text-[14px] outline-none focus:border-link"
        />
        <button
          disabled={busy || !flag.trim()}
          className="rounded-md bg-ink px-5 py-2.5 font-medium text-paper hover:bg-link disabled:opacity-40"
        >
          {busy ? "Checking…" : "Submit flag"}
        </button>
      </div>
      <p aria-live="polite" className={`mt-2 min-h-5 text-sm ${msg?.ok ? "text-ok" : "text-bad"}`}>
        {msg?.text}
      </p>
    </form>
  );
}
