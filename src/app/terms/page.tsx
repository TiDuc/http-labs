import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms · HTTP Labs" };

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-5 leading-relaxed">
      <h1 className="text-3xl font-bold tracking-tight">Terms of service</h1>
      <p className="text-sm text-muted">Last updated: December 22, 2026</p>
      <p>HTTP Labs is a free, educational capture-the-flag site. By using it you agree to the following.</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Attack only the challenge endpoints under /api/lab. Everything else, including login and the scoreboard, is off limits.</li>
        <li>Do not overload the site, attack other players or try to reach systems beyond this site.</li>
        <li>Do not share flags or solutions in a way that spoils the game for others.</li>
        <li>Pick a username that is not offensive and does not impersonate someone else.</li>
        <li>The site is provided as is, with no uptime guarantee. Accounts that break these rules may be removed.</li>
      </ul>
    </article>
  );
}
