"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usernameError } from "@/lib/validation";
import { FieldError } from "./AuthForm";

export default function WelcomeForm({ suggestion }: { suggestion: string }) {
  const router = useRouter();
  const [username, setUsername] = useState(suggestion);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = username.trim();
    const bad = usernameError(name);
    setError(bad);
    if (bad) return;
    setBusy(true);
    try {
      const r = await fetch("/api/auth/google/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: name }),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error ?? "Something went wrong");
        return;
      }
      router.push(d.next ?? "/");
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm pt-4">
      <h1 className="text-3xl font-bold tracking-tight">Pick a username</h1>
      <p className="mt-3 text-muted">Shown on the scoreboard. You can&apos;t change it later.</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        <label className="block text-sm font-medium">
          Username
          <input
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setError("");
            }}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            aria-invalid={!!error}
            aria-describedby={error ? "username-error" : undefined}
            className={`mt-1.5 block w-full rounded-md border px-3 py-2.5 outline-none focus:border-link ${error ? "border-bad" : "border-line"}`}
          />
          <FieldError id="username-error" message={error} />
        </label>
        <button
          disabled={busy}
          className="w-full rounded-md bg-ink py-2.5 font-medium text-paper hover:bg-link disabled:opacity-50"
        >
          {busy ? "Saving…" : "Start playing"}
        </button>
      </form>
    </div>
  );
}
