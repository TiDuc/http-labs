import Link from "next/link";
import Board from "@/components/Board";
import { currentUser } from "@/lib/auth";
import { LEVELS, MAX_POINTS, challenges, toPublic } from "@/lib/labs";
import { getProgress } from "@/lib/scoreboard";

export default async function HomePage() {
  const user = await currentUser();
  const progress = await getProgress(user?.username);

  return (
    <div className="space-y-16">
      <section className="grid items-center gap-10 md:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="text-4xl leading-[1.1] font-bold tracking-tight sm:text-5xl">
            Read the response.
            <br />
            Find the flag.
          </h1>
          <p className="mt-5 max-w-md text-muted">
            {challenges.length} HTTP challenges, from headers to request smuggling. Use curl, Burp or a script.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link href="/challenges/e01" className="rounded-md bg-link px-4 py-2.5 font-medium text-paper hover:bg-ink">
              Start with e01
            </Link>
            {progress ? (
              <span className="text-sm text-muted tabular-nums">
                {progress.score} / {MAX_POINTS} pts
              </span>
            ) : (
              <Link href="/register" className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
                Sign up to save your score
              </Link>
            )}
          </div>
        </div>

        <pre
          aria-label="Example: the flag is hidden in a response header"
          className="overflow-x-auto rounded-lg border border-line bg-wash py-5 font-mono text-[13px] leading-7 sm:text-[15px]"
        >
          <span className="block px-5 text-muted">$ curl -i /api/lab/e01</span>
          <span className="block px-5">HTTP/1.1 200 OK</span>
          <span className="block px-5">Content-Type: application/json</span>
          <span className="block border-l-[3px] border-link bg-[#e8edff] pr-5 pl-[17px] font-semibold text-link">
            X-Flag: CTF&#123;••••••••••&#125;
          </span>
          <span className="block px-5 text-muted">&#123;&quot;message&quot;: &quot;Nothing to see here.&quot;&#125;</span>
        </pre>
      </section>

      <Board levels={LEVELS} challenges={challenges.map(toPublic)} solved={progress?.solved} />
    </div>
  );
}
