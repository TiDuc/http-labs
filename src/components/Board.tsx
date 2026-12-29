import Link from "next/link";
import type { LevelKey, PublicChallenge } from "@/lib/labs/types";
import { LEVEL_MARK } from "./levels";
import { SolvedMark } from "./SolvedMark";

interface Level {
  key: LevelKey;
  label: string;
  points: number;
}

export default function Board({
  levels,
  challenges,
  solved,
}: {
  levels: Level[];
  challenges: PublicChallenge[];
  solved?: Set<string>;
}) {
  return (
    <div className="space-y-12">
      {levels.map((lv) => {
        const list = challenges.filter((c) => c.level === lv.key);
        const done = list.filter((c) => solved?.has(c.id)).length;
        return (
          <section key={lv.key} aria-labelledby={`level-${lv.key}`}>
            <div className="flex items-baseline gap-3 border-b border-ink pb-2">
              <span className={`size-2.5 shrink-0 self-center rounded-[2px] ${LEVEL_MARK[lv.key]}`} aria-hidden />
              <h2 id={`level-${lv.key}`} className="text-lg font-semibold">
                {lv.label}
              </h2>
              <span className="text-sm text-muted">{lv.points} pts each</span>
              {solved && (
                <span className="ml-auto text-sm text-muted tabular-nums">
                  {done}/{list.length}
                </span>
              )}
            </div>
            <ul className="grid sm:grid-cols-2 sm:gap-x-10">
              {list.map((c) => {
                const isDone = solved?.has(c.id) ?? false;
                return (
                  <li key={c.id} className="border-b border-line">
                    <Link href={`/challenges/${c.id}`} className="group flex items-center gap-4 py-3">
                      <span className="w-8 font-mono text-[13px] text-muted">{c.id}</span>
                      <span className={`group-hover:text-link ${isDone ? "text-muted" : ""}`}>{c.title}</span>
                      {isDone && <SolvedMark className="ml-auto" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
