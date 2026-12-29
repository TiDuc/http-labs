import { readFileSync } from "node:fs";
import path from "node:path";
import type { LevelKey } from "@/lib/labs/types";

/**
 * Private reference for the hint assistant: the challenge's own source block plus the
 * level file's shared helpers. Read from src/ at runtime (the server runs from the project
 * folder). Flag templates are stripped, and the real flag needs FLAG_SECRET anyway.
 */
const cache = new Map<string, string>();

function levelFile(level: LevelKey): string {
  return readFileSync(path.join(process.cwd(), "src", "lib", "labs", `${level}.ts`), "utf8");
}

function stripFlags(src: string): string {
  return src.replace(/^\s*flag:\s*["'`].*$/gm, "").replace(/CTF\{[^}\n]*\}/g, "CTF{<hidden>}");
}

export function challengeSource(id: string, level: LevelKey): string {
  const hit = cache.get(id);
  if (hit !== undefined) return hit;
  let out = "";
  try {
    const file = levelFile(level);
    const start = file.indexOf(`\n  {\n    id: "${id}"`);
    if (start >= 0) {
      const rest = file.slice(start + 1);
      const end = rest.search(/\n  \{\n    id: "|\n\];/);
      const block = end >= 0 ? rest.slice(0, end) : rest;
      const exportAt = file.search(/^export const \w+: ChallengeDef\[\]/m);
      const shared = (exportAt > 0 ? file.slice(0, exportAt) : "")
        .replace(/^import[\s\S]*?;\s*$/gm, "")
        .trim();
      out = stripFlags((shared ? `// shared helpers in this level file\n${shared}\n\n` : "") + block);
    }
  } catch {
    out = "";
  }
  cache.set(id, out);
  return out;
}
