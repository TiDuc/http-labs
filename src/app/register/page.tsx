import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { currentUser } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Sign up · HTTP Labs" };

type Params = { next?: string | string[] };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Params> }) {
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next);
  return <AuthForm mode="register" next={next} />;
}
