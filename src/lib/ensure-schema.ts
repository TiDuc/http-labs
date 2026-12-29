import { sql } from "drizzle-orm";
import { db } from "@/db";

// Self-bootstrapping schema so the app works without running drizzle-kit.
let ready: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS users (
          id serial PRIMARY KEY,
          username text NOT NULL UNIQUE,
          password_hash text,
          google_sub text UNIQUE,
          created_at timestamp with time zone NOT NULL DEFAULT now()
        )
      `);
      // Upgrades databases created before Google sign-in existed.
      await db.execute(sql`ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL`);
      await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub text UNIQUE`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash text PRIMARY KEY,
          user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at timestamp with time zone NOT NULL
        )
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS solves (
          id serial PRIMARY KEY,
          player text NOT NULL,
          challenge_id text NOT NULL,
          points integer NOT NULL,
          solved_at timestamp with time zone NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS solves_player_challenge_uq
        ON solves (player, challenge_id)
      `);
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}
