import crypto from "node:crypto";
import type { Challenge, ChallengeDef, LevelKey, PublicChallenge } from "./types";
import { randomHex, store } from "./util";
import { easy } from "./easy";
import { medium } from "./medium";
import { hard } from "./hard";
import { expert } from "./expert";

/**
 * The flags in the level files are only templates: the real flag appends an HMAC of the
 * challenge id under FLAG_SECRET, so reading the source is not enough to score.
 */
function flagSecret(): string {
  const s = process.env.FLAG_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("FLAG_SECRET is required");
  return store("devFlagSecret", () => {
    console.warn("[labs] FLAG_SECRET is not set: using a random per-process secret (flags change on restart)");
    return randomHex(16);
  });
}

function deriveFlag(id: string, template: string): string {
  const tag = crypto.createHmac("sha256", flagSecret()).update(id).digest("hex").slice(0, 10);
  return template.replace(/\}$/, `_${tag}}`);
}

export const LEVELS: { key: LevelKey; label: string; points: number; blurb: string; accent: string }[] = [
  { key: "easy", label: "Easy", points: 10, blurb: "Headers, methods, cookies, query string. Nền tảng của HTTP.", accent: "emerald" },
  { key: "medium", label: "Medium", points: 20, blurb: "Auth, CORS, Range, conditional requests, brute force.", accent: "sky" },
  { key: "hard", label: "Hard", points: 40, blurb: "JWT, SSRF, race condition, HPP, traversal, logic bugs.", accent: "amber" },
  { key: "expert", label: "Expert", points: 80, blurb: "Request smuggling, cache poisoning, crypto, chained exploits.", accent: "rose" },
];

function build(level: LevelKey, defs: ChallengeDef[]): Challenge[] {
  const points = LEVELS.find((l) => l.key === level)!.points;
  return defs.map(({ flag: template, ...d }) => {
    let flag: string | undefined;
    return {
      ...d,
      level,
      points,
      endpoint: `/api/lab/${d.id}`,
      // Lazy, so `next build` does not need FLAG_SECRET.
      get flag() {
        return (flag ??= deriveFlag(d.id, template));
      },
    };
  });
}

export const challenges: Challenge[] = [
  ...build("easy", easy),
  ...build("medium", medium),
  ...build("hard", hard),
  ...build("expert", expert),
];

export function getChallenge(id: string): Challenge | undefined {
  return challenges.find((c) => c.id === id);
}

export function toPublic(c: Challenge): PublicChallenge {
  return {
    id: c.id,
    level: c.level,
    title: c.title,
    points: c.points,
    endpoint: c.endpoint,
  };
}

export const MAX_POINTS = challenges.reduce((s, c) => s + c.points, 0);
