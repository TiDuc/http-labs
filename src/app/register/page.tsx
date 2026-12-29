import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { currentUser } from "@/lib/auth";
import { authErrorMessage } from "@/lib/auth-errors";
import { googleEnabled } from "@/lib/google";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Sign up · HTTP Labs" };

type Params = { next?: string | string[]; error?: string | string[] };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await currentUser()) redirect(next);
  return <AuthForm mode="register" next={next} google={googleEnabled()} initialError={authErrorMessage(sp.error)} />;
}
