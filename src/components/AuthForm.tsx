"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { passwordError, usernameError } from "@/lib/validation";

type Mode = "login" | "register";

const COPY: Record<Mode, { title: string; action: string; busy: string; switchText: string; switchLink: string; switchHref: string }> = {
  login: {
    title: "Log in",
    action: "Log in",
    busy: "Logging in…",
    switchText: "No account yet?",
    switchLink: "Sign up",
    switchHref: "/register",
  },
  register: {
    title: "Create account",
    action: "Create account",
    busy: "Creating…",
    switchText: "Already have an account?",
    switchLink: "Log in",
    switchHref: "/login",
  },
};

const field = "mt-1.5 block w-full rounded-md border px-3 py-2.5 outline-none focus:border-link";

type FieldErrors = { username?: string; password?: string };

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <span id={id} role="alert" className="mt-1.5 block font-normal text-bad">
      {message}
    </span>
  );
}

export default function AuthForm({ mode, next }: { mode: Mode; next: string }) {
  const router = useRouter();
  const t = COPY[mode];
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const name = username.trim();
    const errs: FieldErrors =
      mode === "register"
        ? { username: usernameError(name), password: passwordError(password) }
        : { username: name ? "" : "Enter your username", password: password ? "" : "Enter your password" };
    setFieldErrors(errs);
    if (errs.username || errs.password) return;

    setBusy(true);
    try {
      const r = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: name, password }),
      });
      const d = await r.json();
      if (!r.ok) {
        const msg = d.error ?? "Something went wrong";
        if (d.field === "username" || d.field === "password") setFieldErrors({ [d.field]: msg });
        else setError(msg);
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const switchHref = next === "/" ? t.switchHref : `${t.switchHref}?next=${encodeURIComponent(next)}`;

  return (
    <div className="mx-auto max-w-sm pt-4">
      <h1 className="text-3xl font-bold tracking-tight">{t.title}</h1>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        <label className="block text-sm font-medium">
          Username
          <input
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setFieldErrors((f) => ({ ...f, username: "" }));
            }}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={!!fieldErrors.username}
            aria-describedby={fieldErrors.username ? "username-error" : undefined}
            className={`${field} ${fieldErrors.username ? "border-bad" : "border-line"}`}
          />
          <FieldError id="username-error" message={fieldErrors.username} />
        </label>
        <label className="block text-sm font-medium">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setFieldErrors((f) => ({ ...f, password: "" }));
            }}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            aria-invalid={!!fieldErrors.password}
            aria-describedby={fieldErrors.password ? "password-error" : undefined}
            className={`${field} ${fieldErrors.password ? "border-bad" : "border-line"}`}
          />
          <FieldError id="password-error" message={fieldErrors.password} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        <button
          disabled={busy}
          className="w-full rounded-md bg-ink py-2.5 font-medium text-paper hover:bg-link disabled:opacity-50"
        >
          {busy ? t.busy : t.action}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        {t.switchText}{" "}
        <Link href={switchHref} className="font-medium text-link hover:underline">
          {t.switchLink}
        </Link>
      </p>
    </div>
  );
}
