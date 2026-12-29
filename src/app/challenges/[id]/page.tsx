import Link from "next/link";
import { notFound } from "next/navigation";
import CurlBox from "@/components/CurlBox";
import FlagForm from "@/components/FlagForm";
import { LEVEL_MARK } from "@/components/levels";
import { SolvedMark } from "@/components/SolvedMark";
import { currentUser } from "@/lib/auth";
import { LEVELS, challenges, getChallenge, toPublic } from "@/lib/labs";
import { getProgress } from "@/lib/scoreboard";

export default async function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = getChallenge(id);
  if (!found) notFound();
  const c = toPublic(found);
  const level = LEVELS.find((l) => l.key === c.level)!;
  const idx = challenges.findIndex((x) => x.id === c.id);
  const prev = challenges[idx - 1];
  const next = challenges[idx + 1];
  const user = await currentUser();
  const progress = await getProgress(user?.username);
  const solved = progress?.solved.has(c.id) ?? false;

  return (
    <article className="mx-auto max-w-2xl">
      <Link href="/" className="text-sm text-muted hover:text-ink">
        All challenges
      </Link>

      <header className="mt-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span className="flex items-center gap-2">
            <span className={`size-2.5 rounded-[2px] ${LEVEL_MARK[c.level]}`} aria-hidden />
            {level.label}
          </span>
          <span className="tabular-nums">{c.points} pts</span>
          {solved && (
            <span className="flex items-center gap-1.5 text-ok">
              <SolvedMark /> Solved
            </span>
          )}
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">
          <span className="mr-3 font-mono text-xl font-normal text-muted">{c.id}</span>
          {c.title}
        </h1>
      </header>

      <section className="mt-10">
        <CurlBox endpoint={c.endpoint} />
      </section>

      <section className="mt-10 border-t border-line pt-8">
        {user ? (
          <FlagForm id={c.id} />
        ) : (
          <p className="text-muted">
            <Link href={`/login?next=/challenges/${c.id}`} className="font-medium text-link hover:underline">
              Log in
            </Link>{" "}
            to submit flags.
          </p>
        )}
      </section>

      <nav className="mt-12 flex justify-between gap-6 border-t border-line pt-6 text-sm">
        {prev ? (
          <Link href={`/challenges/${prev.id}`} className="text-muted hover:text-ink">
            <span className="block">Previous</span>
            <span className="font-medium text-ink">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`/challenges/${next.id}`} className="text-right text-muted hover:text-ink">
            <span className="block">Next</span>
            <span className="font-medium text-ink">{next.title}</span>
          </Link>
        )}
      </nav>
    </article>
  );
}
