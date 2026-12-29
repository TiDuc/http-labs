import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import WelcomeForm from "@/components/WelcomeForm";
import { PENDING_COOKIE, openPending, suggestUsername } from "@/lib/google";

export const metadata: Metadata = { title: "Pick a username · HTTP Labs" };

export default async function WelcomePage() {
  const pending = openPending((await cookies()).get(PENDING_COOKIE)?.value);
  if (!pending) redirect("/login?error=google_expired");
  return <WelcomeForm suggestion={suggestUsername(pending.name)} />;
}
