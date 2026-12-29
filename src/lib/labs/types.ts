import type { NextRequest } from "next/server";

export type LevelKey = "easy" | "medium" | "hard" | "expert";

export interface Ctx {
  req: NextRequest;
  url: URL;
  method: string;
  /** Raw (NOT percent-decoded) path segments after /api/lab/<id>/ */
  rest: string[];
}

export interface ChallengeDef {
  id: string;
  title: string;
  category: string;
  flag: string;
  handler: (ctx: Ctx, flag: string) => Response | Promise<Response>;
}

export interface Challenge extends ChallengeDef {
  level: LevelKey;
  points: number;
  endpoint: string;
}

export interface PublicChallenge {
  id: string;
  level: LevelKey;
  title: string;
  points: number;
  endpoint: string;
}
