import type { LevelKey } from "@/lib/labs/types";

// Full class names only: Tailwind cannot see classes assembled at runtime.
export const LEVEL_MARK: Record<LevelKey, string> = {
  easy: "bg-lvl-easy",
  medium: "bg-lvl-medium",
  hard: "bg-lvl-hard",
  expert: "bg-lvl-expert",
};
