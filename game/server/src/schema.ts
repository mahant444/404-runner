import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One row per finished run: the player's leaderboard name, the score
// chased, vada collected, and distance covered in metres.
export const runs = sqliteTable("runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  score: integer("score").notNull(),
  bits: integer("bits").notNull(),
  distance: integer("distance").notNull(),
  name: text("name").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Server-issued run sessions (anti-cheat): a score can only be submitted
// with a fresh, single-use token the server handed out when the run
// started, and only after enough real time has passed for the claimed
// distance. Same rule for every player.
export const runSessions = sqliteTable("run_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  token: text("token").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
});
