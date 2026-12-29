import type { Metadata } from "next";
import { Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import Assistant from "@/components/Assistant";
import LogoutButton from "@/components/LogoutButton";
import { aiEnabled } from "@/lib/ai";
import { currentUser } from "@/lib/auth";
import { getProgress } from "@/lib/scoreboard";
import "./globals.css";

export const dynamic = "force-dynamic";

const text = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-text",
});
const code = JetBrains_Mono({ subsets: ["latin"], variable: "--font-code" });

export const metadata: Metadata = {
  title: "HTTP Labs",
  description: "40 HTTP challenges. Read the response, find the flag.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  const progress = await getProgress(user?.username);

  return (
    <html lang="vi" className={`${text.variable} ${code.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4 sm:px-6">
            <Link href="/" className="text-[17px] font-bold tracking-tight">
              HTTP Labs
            </Link>
            <nav className="flex gap-5 text-sm text-muted">
              <Link href="/" className="hover:text-ink">
                Challenges
              </Link>
              <Link href="/scoreboard" className="hover:text-ink">
                Scoreboard
              </Link>
            </nav>
            <div className="ml-auto flex items-center gap-4 text-sm">
              {user ? (
                <>
                  <span className="font-semibold">{user.username}</span>
                  <span className="tabular-nums text-muted">{progress?.score ?? 0} pts</span>
                  <LogoutButton />
                </>
              ) : (
                <>
                  <Link href="/login" className="text-muted hover:text-ink">
                    Log in
                  </Link>
                  <Link href="/register" className="rounded-md bg-ink px-3 py-1.5 font-medium text-paper hover:bg-link">
                    Sign up
                  </Link>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">{children}</main>
        <footer className="mx-auto flex max-w-5xl gap-5 px-4 pb-10 text-sm text-muted sm:px-6">
          <Link href="/privacy" className="hover:text-ink">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-ink">
            Terms
          </Link>
        </footer>
        {aiEnabled() && user && <Assistant />}
      </body>
    </html>
  );
}
