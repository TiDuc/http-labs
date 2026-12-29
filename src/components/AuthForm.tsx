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

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <span id={id} role="alert" className="mt-1.5 block font-normal text-bad">
      {message}
    </span>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export default function AuthForm({
  mode,
  next,
  google,
  initialError = "",
}: {
  mode: Mode;
  next: string;
  google: boolean;
  initialError?: string;
}) {
  const router = useRouter();
  const t = COPY[mode];
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError);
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
      {google && (
        <>
          {/* A plain link: the OAuth start is a full-page navigation, not a fetch. */}
          <a
            href={`/api/auth/google${next === "/" ? "" : `?next=${encodeURIComponent(next)}`}`}
            className="mt-8 flex w-full items-center justify-center gap-3 rounded-md border border-line py-2.5 font-medium hover:bg-wash"
          >
            <GoogleMark />
            Continue with Google
          </a>
          <div className="mt-6 flex items-center gap-3 text-sm text-muted" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}
      <form onSubmit={submit} noValidate className={`${google ? "mt-6" : "mt-8"} space-y-5`}>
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
