import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy · HTTP Labs" };

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-5 leading-relaxed">
      <h1 className="text-3xl font-bold tracking-tight">Privacy policy</h1>
      <p className="text-sm text-muted">Last updated: December 22, 2026</p>
      <p>HTTP Labs is a free training site for learning how HTTP works. It keeps as little data as it can.</p>

      <h2 className="pt-4 text-lg font-semibold">What we store</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Your username, which appears on the public scoreboard.</li>
        <li>A hash of your password, if you sign up with a password. The password itself is never stored.</li>
        <li>
          Your Google account ID, if you sign in with Google. We ask Google only for your basic profile and do not
          store your name, email address or photo.
        </li>
        <li>Which challenges you solved and when.</li>
        <li>A session cookie that keeps you logged in.</li>
      </ul>

      <h2 className="pt-4 text-lg font-semibold">How we use it</h2>
      <p>Only to run the site: log you in, record your solves and show the scoreboard. We do not sell or share it, and there are no ads or third-party trackers.</p>

      <h2 className="pt-4 text-lg font-semibold">Deleting your data</h2>
      <p>Ask the lab organizer to delete your account. Your account, sessions and scores are then removed.</p>
    </article>
  );
}
