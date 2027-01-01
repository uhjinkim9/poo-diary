import {
  FOOD_TAG_META,
  type BodyProfile,
  type Gender,
  type GoalMode,
} from "@poo-diary/shared";
import type {EntityManager} from "typeorm";
import {
  DAY_MS,
  KOREA_TIME_ZONE,
  addDays,
  daysBetween,
  koreaDate,
  koreaStartOfDay,
} from "../common/korea-date";
import {compositionFocus} from "./advice-composition";

export function adviceWindow(now: Date, days = 14) {
  const today = koreaDate(now);
  const firstDay = addDays(today, 1 - days);
  return {today, firstDay, since: koreaStartOfDay(firstDay), now};
}

type AdviceWindow = ReturnType<typeof adviceWindow>;

export interface CycleContext {
  phase: "월경 중" | "월경 전후 추정" | "월경 종료 후";
  expectedStart: string | null;
}

function cycleContext(
  cycles: {startedAt: string; endedAt: string | null}[],
  today: string,
): CycleContext | undefined {
  const [latest] = cycles;
  if (!latest) return undefined;
  const intervals = cycles
    .slice(1)
    .map((cycle, index) =>
      daysBetween(cycle.startedAt, cycles[index].startedAt),
    )
    .filter((days) => days > 0 && days <= 90);
  const average = intervals.length
    ? Math.round(
        intervals.reduce((sum, days) => sum + days, 0) / intervals.length,
      )
    : null;
  const daysSinceStart = daysBetween(latest.startedAt, today);
  const expectedStart =
    average && daysSinceStart <= average + 7
      ? addDays(latest.startedAt, average)
      : null;
  const phase =
    !latest.endedAt || latest.endedAt >= today
      ? "월경 중"
      : expectedStart && daysBetween(today, expectedStart) <= 7
        ? "월경 전후 추정"
        : "월경 종료 후";
  return {phase, expectedStart};
}

/**
 * 최근 월경 기록에서 현재 주기 단계와 다음 시작일 추정치를 구한다.
 * 일일 팁(`collectAdviceContext`)과 AI 질문 맥락(`collectQuestionContext`)이 같은 기준을 쓴다.
 */
export async function collectCycleContext(
  manager: EntityManager,
  userId: string,
  today: string,
): Promise<CycleContext | undefined> {
  const cycles = await manager.query<
    {startedAt: string; endedAt: string | null}[]
  >(
    `
        SELECT "startedAt"::text, "endedAt"::text FROM "menstrual_cycle"
        WHERE "mercuryUserId" = $1 AND "startedAt" <= $2 ORDER BY "startedAt" DESC LIMIT 7
      `,
    [userId, today],
  );
  return cycleContext(cycles, today);
}

function streak(days: string[]) {
  const recorded = new Set(days);
  let count = 0;
  for (
    let date = days[0];
    date && recorded.has(date);
    date = addDays(date, -1)
  )
    count++;
  return count;
}

/**
 * AI 팁을 만든 시각(`since`) 이후에 배변·식단·운동 기록이 추가되거나 수정됐는지 확인한다.
 */
export async function hasNewRecordsSince(
  manager: EntityManager,
  userId: string,
  since: Date,
): Promise<boolean> {
  const rows = await manager.query<{hasNew: boolean}[]>(
    `
    SELECT (
      EXISTS (SELECT 1 FROM "diary_entry" WHERE "mercuryUserId" = $1 AND "updatedAt" > $2)
      OR EXISTS (SELECT 1 FROM "food_entry" WHERE "mercuryUserId" = $1 AND "updatedAt" > $2)
      OR EXISTS (SELECT 1 FROM "workout_session" WHERE "mercuryUserId" = $1 AND "updatedAt" > $2)
    ) AS "hasNew"
  `,
    [userId, since],
  );
  return rows[0]?.hasNew === true;
}

export async function collectAdviceContext(
  manager: EntityManager,
  userId: string,
  profile: {
    goalMode: GoalMode;
    cycleEnabled: boolean;
    heightCm?: number | null;
    gender?: Gender | null;
  },
  window: AdviceWindow,
) {
  const bodyProfile: BodyProfile = {
    heightCm: profile.heightCm ?? null,
    gender: profile.gender ?? null,
  };
  const params = [userId, window.since, window.now];
  const gut = (
    await manager.query<
      {
        recorded: number;
        hard: number;
        loose: number;
        pain: number;
        bloatingMentions: number;
        discomfortMentions: number;
      }[]
    >(
      `
    SELECT count(*)::int AS recorded,
           count(*) FILTER (WHERE "bristolType" <= 2)::int AS hard,
           count(*) FILTER (WHERE "bristolType" >= 6)::int AS loose,
           count(*) FILTER (WHERE "hasPain")::int AS pain,
           count(*) FILTER (WHERE memo ~ '복부[ ]*팽만|더부룩|가스')::int AS "bloatingMentions",
           count(*) FILTER (WHERE memo ~ '불편|복통|경련')::int AS "discomfortMentions"
      FROM "diary_entry"
     WHERE "mercuryUserId" = $1 AND "recordedAt" BETWEEN $2 AND $3
  `,
      params,
    )
  )[0];
  const [noBowel] = await manager.query<{days: number}[]>(
    `
    SELECT count(*)::int AS days FROM "daily_bowel_status"
    WHERE "mercuryUserId" = $1 AND "statusDate" BETWEEN $2 AND $3 AND "noBowelMovement"
  `,
    [userId, window.firstDay, window.today],
  );
  const foods = await manager.query<
    {mealKey: string; tags: unknown; recentMenu: string | null}[]
  >(
    `
    SELECT coalesce("mealGroupId"::text, date_trunc('minute', "recordedAt")::text) AS "mealKey", tags,
           CASE WHEN "recordedAt" >= $4 THEN menu END AS "recentMenu"
      FROM "food_entry" WHERE "mercuryUserId" = $1 AND "recordedAt" BETWEEN $2 AND $3
      AND btrim(menu) <> '' AND menu <> '기존 식단 태그'
      ORDER BY "recordedAt" DESC, id DESC
  `,
    [...params, new Date(window.now.getTime() - 3 * DAY_MS)],
  );
  const foodTags: Record<string, number> = {};
  const meals = new Map<string, Set<string>>();
  const recentMenus = new Map<string, string>();
  for (const {mealKey, tags, recentMenu} of foods) {
    if (recentMenu && recentMenus.size < 8) {
      const menu = Array.from(recentMenu.trim().replace(/\s+/g, " "))
        .slice(0, 40)
        .join("")
        .trimEnd();
      const key = menu.toLowerCase();
      if (menu && !recentMenus.has(key)) recentMenus.set(key, menu);
    }
    const mealTags = meals.get(mealKey) ?? new Set<string>();
    if (Array.isArray(tags)) {
      for (const tag of tags) {
        if (
          typeof tag === "string" &&
          Object.prototype.hasOwnProperty.call(FOOD_TAG_META, tag)
        )
          mealTags.add(tag);
      }
    }
    meals.set(mealKey, mealTags);
  }
  for (const tags of meals.values()) {
    for (const tag of tags) foodTags[tag] = (foodTags[tag] ?? 0) + 1;
  }
  const workouts = await manager.query<
    {
      day: string;
      kind: string;
      strengthSets: number;
      cardioSeconds: number;
      runningKm: number;
    }[]
  >(
    `
    SELECT w."workoutDate"::text AS day, w.kind,
           (SELECT count(*)::int FROM "strength_set" s WHERE s."sessionId" = w.id) AS "strengthSets",
           (SELECT coalesce(sum(coalesce(c."durationMinutes", 0) * 60 + coalesce(c."durationSeconds", 0)), 0)::int
              FROM "cardio_record" c WHERE c."sessionId" = w.id) AS "cardioSeconds",
           coalesce(w."runningDistanceKm", 0)::float8 AS "runningKm"
      FROM "workout_session" w
     WHERE w."mercuryUserId" = $1 AND w."workoutDate" BETWEEN $2 AND $3
     ORDER BY w."workoutDate" DESC
  `,
    [userId, window.firstDay, window.today],
  );
  const inBodyMeasurements = await manager.query<
    {
      measuredDate: string;
      weightKg: number | null;
      skeletalMuscleKg: number | null;
      bodyFatKg: number | null;
      bodyFatPercent: number | null;
      bmi: number | null;
    }[]
  >(
    `
    SELECT to_char("measuredAt" AT TIME ZONE '${KOREA_TIME_ZONE}', 'YYYY-MM-DD') AS "measuredDate",
           "weightKg", "skeletalMuscleKg", "bodyFatKg", "bodyFatPercent", "bmi"
      FROM "inbody_record" WHERE "userId" = $1 AND "measuredAt" <= $2
      AND ("weightKg" IS NOT NULL OR "skeletalMuscleKg" IS NOT NULL OR "bodyFatKg" IS NOT NULL OR "bodyFatPercent" IS NOT NULL)
      ORDER BY "measuredAt" DESC LIMIT 3
  `,
    [userId, window.now],
  );
  const [inBody, previousInBody] = inBodyMeasurements;
  const delta = (latest: number | null, previous: number | null) =>
    latest === null || previous === null
      ? null
      : Number((latest - previous).toFixed(2));
  const compositionChange =
    inBody && previousInBody
      ? {
          weightKg: delta(inBody.weightKg, previousInBody.weightKg),
          skeletalMuscleKg: delta(
            inBody.skeletalMuscleKg,
            previousInBody.skeletalMuscleKg,
          ),
          bodyFatKg: delta(inBody.bodyFatKg, previousInBody.bodyFatKg),
          bodyFatPercentagePoints: delta(
            inBody.bodyFatPercent,
            previousInBody.bodyFatPercent,
          ),
        }
      : undefined;
  const inBodyChange =
    compositionChange && previousInBody
      ? {
          previousMeasuredDate: previousInBody.measuredDate,
          ...compositionChange,
          focus: compositionFocus(profile.goalMode, compositionChange),
        }
      : undefined;
  const cycle = profile.cycleEnabled
    ? await collectCycleContext(manager, userId, window.today)
    : undefined;

  return {
    date: window.today,
    recentRecordsFrom: window.firstDay,
    goalMode: profile.goalMode,
    inBodyMeasurements,
    inBodyChange,
    gut: {...gut, noBowelDays: noBowel.days},
    meals: {
      count: meals.size,
      taggedMeals: [...meals.values()].filter((tags) => tags.size > 0).length,
      foodTags,
      recentMenus: [...recentMenus.values()],
    },
    workouts: {
      sessions: workouts.length,
      days: new Set(workouts.map(({day}) => day)).size,
      lastWorkoutDay: workouts[0]?.day,
      daysSinceLastWorkout: workouts[0]
        ? daysBetween(workouts[0].day, window.today)
        : undefined,
      lastWorkoutStreak: streak(workouts.map(({day}) => day)),
      recent: workouts.slice(0, 14),
    },
    ...(bodyProfile.heightCm !== null || bodyProfile.gender !== null
      ? {bodyProfile}
      : {}),
    ...(cycle ? {cycle} : {}),
  };
}
