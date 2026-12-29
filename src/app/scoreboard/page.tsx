import { currentUser } from "@/lib/auth";
import { MAX_POINTS, challenges } from "@/lib/labs";
import { getScoreboard } from "@/lib/scoreboard";

export default async function ScoreboardPage() {
  const [rows, user] = await Promise.all([getScoreboard(), currentUser()]);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-bold tracking-tight">Scoreboard</h1>
      <p className="mt-2 text-sm text-muted">Max {MAX_POINTS} pts. Ties go to whoever got there first.</p>

      {rows.length === 0 ? (
        <p className="mt-10 text-muted">No solves yet. The first flag takes the top spot.</p>
      ) : (
        <table className="mt-8 w-full text-left">
          <thead className="text-sm text-muted">
            <tr className="border-b border-ink">
              <th className="w-12 py-2 font-normal">Rank</th>
              <th className="py-2 font-normal">Player</th>
              <th className="py-2 text-right font-normal">Solved</th>
              <th className="py-2 text-right font-normal">Score</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((r, i) => {
              const me = r.player === user?.username;
              return (
                <tr key={r.player} className={`border-b border-line ${me ? "bg-[#e8edff]" : ""}`}>
                  <td className="py-3 pl-1 text-muted">{i + 1}</td>
                  <td className={`py-3 ${me ? "font-semibold text-link" : "font-medium"}`}>{r.player}</td>
                  <td className="py-3 text-right text-muted">
                    {r.solved}/{challenges.length}
                  </td>
                  <td className="py-3 pr-1 text-right font-semibold">{r.score}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
