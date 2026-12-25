import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import * as schema from "./schema";

const runShape = z.object({
  id: z.number(),
  score: z.number(),
  bits: z.number(),
  distance: z.number(),
  name: z.string(),
  created_at: z.string(),
});

// --- Anti-cheat: ONE rule set for every player, no exceptions -----------
// Real run maths (client scoreOf): score = floor(distPx/22) + bits*25 +
// bossBonus, distance = floor(distPx/50) metres, final boss at 1400m,
// bossBonus max = 6*500 + 1500 = 4500. So any genuine run must satisfy:
//   distance <= 2000m (1400m course + final-fight drift headroom)
//   bits     <= 2*distance + 100   (vada spawn density ceiling)
//   25*bits  <= score <= 3*distance + 25*bits + 4500
// Impossible runs are rejected server-side whoever sends them — editing
// the client, localStorage or the request cannot bypass this.
const MAX_DISTANCE_M = 2000;
const MAX_BOSS_BONUS = 4500;
function plausibleRun(score: number, bits: number, distance: number): boolean {
  if (distance > MAX_DISTANCE_M) return false;
  if (bits > 2 * distance + 100) return false;
  if (score < 25 * bits) return false;
  if (score > 3 * distance + 25 * bits + MAX_BOSS_BONUS) return false;
  return true;
}
function cleanName(name: string): string {
  // Strip control chars / markup, collapse spaces — same for everyone.
  return name
    .replace(/[^\p{L}\p{N} _.\-']/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
}

export const Actions = {
  getScores: defineAction({
    description:
      "Returns the best score, total finished runs, and the named friends leaderboard for 404 Runner.",
    request: z.object({}),
    response: z.object({
      best: z.number(),
      totalRuns: z.number(),
      topRuns: z.array(runShape),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const top = await db
        .select()
        .from(schema.runs)
        .orderBy(desc(schema.runs.score), desc(schema.runs.id))
        .limit(8);
      const [agg] = await db
        .select({
          best: sql<number>`coalesce(max(${schema.runs.score}), 0)`,
          total: sql<number>`count(*)`,
        })
        .from(schema.runs);
      return {
        best: agg?.best ?? 0,
        totalRuns: agg?.total ?? 0,
        topRuns: top.map((r) => ({
          id: r.id,
          score: r.score,
          bits: r.bits,
          distance: r.distance,
          name: r.name,
          created_at: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  startRunSession: defineAction({
    description:
      "Issues a single-use server run token when a 404 Runner run starts; scores can only be submitted with one, after enough real time for the distance claimed.",
    request: z.object({}),
    response: z.object({ token: z.string() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const token = crypto.randomUUID() + crypto.randomUUID();
      await db.insert(schema.runSessions).values({ token });
      // Opportunistic cleanup of expired unused sessions (>2h).
      await db
        .delete(schema.runSessions)
        .where(lt(schema.runSessions.createdAt, new Date(Date.now() - 2 * 3600_000)));
      return { token };
    },
  }),

  submitScore: defineAction({
    description:
      "Records one finished 404 Runner run after equal-for-all anti-cheat validation, and returns its rank and whether it set a new best.",
    request: z.object({
      score: z.number().int().min(0).max(100_000),
      bits: z.number().int().min(0).max(10_000),
      distance: z.number().int().min(0).max(MAX_DISTANCE_M),
      name: z.string().trim().max(16).default(""),
      token: z.string().min(10).max(200),
    }),
    response: z.object({
      id: z.number(),
      best: z.number(),
      isBest: z.boolean(),
      rank: z.number(),
    }),
    async handler(ctx, args) {
      // Tamper / hack check first — identical limits for every player.
      if (!plausibleRun(args.score, args.bits, args.distance)) {
        throw new Error("Run rejected: score does not match distance and vada collected.");
      }
      const name = cleanName(args.name);
      const db = ctx.db<typeof schema>();
      const now = Date.now();
      // Server-issued session proof: token must exist, be unused, be
      // fresh (<2h), and be old enough that the claimed distance could
      // really have been run (max scroll ~22 m/s with headroom).
      const [session] = await db
        .select()
        .from(schema.runSessions)
        .where(
          and(
            eq(schema.runSessions.token, args.token),
            isNull(schema.runSessions.usedAt),
          ),
        )
        .limit(1);
      if (!session) {
        throw new Error("Run rejected: no valid server run session. Start the run again.");
      }
      const ageMs = now - session.createdAt.getTime();
      if (ageMs > 2 * 3600_000) {
        throw new Error("Run rejected: run session expired. Start the run again.");
      }
      if (ageMs < (args.distance / 22) * 1000) {
        throw new Error("Run rejected: distance claimed faster than the game can run.");
      }
      // Replay guard: the exact same run again within 15s is a resend.
      const [dup] = await db
        .select({ n: sql<number>`count(*)` })
        .from(schema.runs)
        .where(
          and(
            eq(schema.runs.score, args.score),
            eq(schema.runs.bits, args.bits),
            eq(schema.runs.distance, args.distance),
            eq(schema.runs.name, name),
            gt(schema.runs.createdAt, new Date(now - 15_000)),
          ),
        );
      if ((dup?.n ?? 0) > 0) {
        throw new Error("Run already recorded.");
      }
      // Flood guard: no player can spam the board (same cap for all).
      const [recent] = await db
        .select({ n: sql<number>`count(*)` })
        .from(schema.runs)
        .where(
          and(
            eq(schema.runs.name, name),
            gt(schema.runs.createdAt, new Date(now - 60_000)),
          ),
        );
      if ((recent?.n ?? 0) >= 20) {
        throw new Error("Too many runs submitted — wait a minute and play again.");
      }
      const [before] = await db
        .select({ best: sql<number>`coalesce(max(${schema.runs.score}), 0)` })
        .from(schema.runs);
      const previousBest = before?.best ?? 0;
      await db
        .update(schema.runSessions)
        .set({ usedAt: new Date(now) })
        .where(eq(schema.runSessions.id, session.id));
      const [inserted] = await db
        .insert(schema.runs)
        .values({
          score: args.score,
          bits: args.bits,
          distance: args.distance,
          name,
        })
        .returning();
      if (!inserted) throw new Error("submitScore: insert returned no rows");
      const [ahead] = await db
        .select({ n: sql<number>`count(*)` })
        .from(schema.runs)
        .where(gt(schema.runs.score, args.score));
      ctx.invalidateQueries();
      return {
        id: inserted.id,
        best: Math.max(previousBest, args.score),
        isBest: args.score > previousBest,
        rank: (ahead?.n ?? 0) + 1,
      };
    },
  }),
} satisfies ActionsModule;
