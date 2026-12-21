import {FOOD_TAG_META, type GoalMode} from "@poo-diary/shared";
import type {EntityManager} from "typeorm";

export const SEOUL_ZONE = "Asia/Seoul";
const DAY = 86_400_000;
const dayFormatter = new Intl.DateTimeFormat("en-CA", {timeZone: SEOUL_ZONE});
export const seoulDay = (date: Date) => dayFormatter.format(date);

function dayOffset(date: string, offset: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + offset * DAY).toISOString().slice(0, 10);
}

export function adviceWindow(now: Date) {
  const today = seoulDay(now);
  const firstDay = dayOffset(today, -13);
  return {today, firstDay, since: new Date(firstDay + "T00:00:00+09:00"), now};
}

type AdviceWindow = ReturnType<typeof adviceWindow>;
const cycleGap = (from: string, to: string) =>
  (Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY;

function cycleContext(cycles: {startedAt: string; endedAt: string | null}[], today: string) {
  const [latest] = cycles;
  if (!latest) return undefined;
  const intervals = cycles.slice(1).map((cycle, index) => cycleGap(cycle.startedAt, cycles[index].startedAt))
    .filter((days) => days > 0 && days <= 90);
  const average = intervals.length ? Math.round(intervals.reduce((sum, days) => sum + days, 0) / intervals.length) : null;
  const daysSinceStart = cycleGap(latest.startedAt, today);
  const expectedStart = average && daysSinceStart <= average + 7 ? dayOffset(latest.startedAt, average) : null;
  const phase = !latest.endedAt || latest.endedAt >= today
    ? "생리 중"
    : expectedStart && cycleGap(today, expectedStart) <= 7
      ? "월경 전후 추정"
      : "생리 종료 후";
  return {phase, expectedStart};
}

function streak(days: string[]) {
  const recorded = new Set(days);
  let count = 0;
  for (let date = days[0]; date && recorded.has(date); date = dayOffset(date, -1)) count++;
  return count;
}

export async function collectAdviceContext(
  manager: EntityManager,
  userId: string,
  profile: {goalMode: GoalMode; cycleEnabled: boolean},
  window: AdviceWindow,
) {
  const params = [userId, window.since, window.now];
  const gut = (await manager.query<{
    recorded: number;
    hard: number;
    loose: number;
    pain: number;
    bloatingMentions: number;
    discomfortMentions: number;
  }[]>(`
    SELECT count(*)::int AS recorded,
           count(*) FILTER (WHERE "bristolType" <= 2)::int AS hard,
           count(*) FILTER (WHERE "bristolType" >= 6)::int AS loose,
           count(*) FILTER (WHERE "hasPain")::int AS pain,
           count(*) FILTER (WHERE memo ~ '복부[ ]*팽만|더부룩|가스')::int AS "bloatingMentions",
           count(*) FILTER (WHERE memo ~ '불편|복통|경련')::int AS "discomfortMentions"
      FROM "diary_entry"
     WHERE "mercuryUserId" = $1 AND "recordedAt" BETWEEN $2 AND $3
  `, params))[0];
  const [noBowel] = await manager.query<{days: number}[]>(`
    SELECT count(*)::int AS days FROM "daily_bowel_status"
    WHERE "mercuryUserId" = $1 AND "statusDate" BETWEEN $2 AND $3 AND "noBowelMovement"
  `, [userId, window.firstDay, window.today]);
  const foods = await manager.query<{mealAt: string; tags: unknown}[]>(`
    SELECT date_trunc('minute', "recordedAt")::text AS "mealAt", tags
      FROM "food_entry" WHERE "mercuryUserId" = $1 AND "recordedAt" BETWEEN $2 AND $3
      AND btrim(menu) <> '' AND menu <> '기존 식단 태그'
  `, params);
  const foodTags: Record<string, number> = {};
  const meals = new Map<string, Set<string>>();
  for (const {mealAt, tags} of foods) {
    const mealTags = meals.get(mealAt) ?? new Set<string>();
    if (Array.isArray(tags)) {
      for (const tag of tags) {
        if (typeof tag === "string" && Object.prototype.hasOwnProperty.call(FOOD_TAG_META, tag)) mealTags.add(tag);
      }
    }
    meals.set(mealAt, mealTags);
  }
  for (const tags of meals.values()) {
    for (const tag of tags) foodTags[tag] = (foodTags[tag] ?? 0) + 1;
  }
  const workouts = await manager.query<{day: string; kind: string; strengthSets: number; cardioSeconds: number; runningKm: number}[]>(`
    SELECT w."workoutDate"::text AS day, w.kind,
           (SELECT count(*)::int FROM "strength_set" s WHERE s."sessionId" = w.id) AS "strengthSets",
           (SELECT coalesce(sum(coalesce(c."durationMinutes", 0) * 60 + coalesce(c."durationSeconds", 0)), 0)::int
              FROM "cardio_record" c WHERE c."sessionId" = w.id) AS "cardioSeconds",
           coalesce(w."runningDistanceKm", 0)::float8 AS "runningKm"
      FROM "workout_session" w
     WHERE w."mercuryUserId" = $1 AND w."workoutDate" BETWEEN $2 AND $3
     ORDER BY w."workoutDate" DESC
  `, [userId, window.firstDay, window.today]);
  const inBody = (await manager.query(`
    SELECT "weightKg", "skeletalMuscleKg", "bodyFatKg", "bodyFatPercent"
      FROM "inbody_record" WHERE "userId" = $1 AND "measuredAt" BETWEEN $2 AND $3
      ORDER BY "measuredAt" DESC LIMIT 1
  `, params))[0];
  const cycle = profile.cycleEnabled
    ? cycleContext(await manager.query<{startedAt: string; endedAt: string | null}[]>(`
        SELECT "startedAt"::text, "endedAt"::text FROM "menstrual_cycle"
        WHERE "mercuryUserId" = $1 AND "startedAt" <= $2 ORDER BY "startedAt" DESC LIMIT 7
      `, [userId, window.today]), window.today)
    : undefined;

  return {
    date: window.today,
    goalMode: profile.goalMode,
    inBody,
    gut: {...gut, noBowelDays: noBowel.days},
    meals: {count: meals.size, foodTags},
    workouts: {
      sessions: workouts.length,
      days: new Set(workouts.map(({day}) => day)).size,
      lastWorkoutDay: workouts[0]?.day,
      lastWorkoutStreak: streak(workouts.map(({day}) => day)),
      recent: workouts.slice(0, 14),
    },
    ...(cycle ? {cycle} : {}),
  };
}

export async function activeAdviceUsers(manager: EntityManager, window: AdviceWindow) {
  return manager.query<{id: string}[]>(`
    WITH recent AS (
      SELECT "mercuryUserId" AS id FROM "diary_entry" WHERE "recordedAt" BETWEEN $1 AND $2
      UNION SELECT "mercuryUserId" FROM "food_entry" WHERE "recordedAt" BETWEEN $1 AND $2
      UNION SELECT "userId" FROM "inbody_record" WHERE "measuredAt" BETWEEN $1 AND $2
      UNION SELECT "mercuryUserId" FROM "workout_session" WHERE "workoutDate" BETWEEN $3 AND $4
      UNION SELECT "mercuryUserId" FROM "daily_bowel_status" WHERE "statusDate" BETWEEN $3 AND $4
      UNION SELECT c."mercuryUserId" FROM "menstrual_cycle" c
             JOIN "mercury_user" u ON u.mercury_user_id = c."mercuryUserId" AND u."cycleEnabled"
             WHERE c."startedAt" BETWEEN $3 AND $4 OR c."endedAt" BETWEEN $3 AND $4
    )
    SELECT u.mercury_user_id AS id FROM "mercury_user" u
    JOIN recent r ON r.id = u.mercury_user_id
    WHERE u."accountStatus" = 'ACTIVE'
    AND NOT EXISTS (
      SELECT FROM "daily_advice" d WHERE d."userId" = u.mercury_user_id AND d."adviceDate" = $4
    )
    ORDER BY u.mercury_user_id
  `, [window.since, window.now, window.firstDay, window.today]);
}
