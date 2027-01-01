import {
  FOOD_TAGS,
  FOOD_TAG_META,
  type BodyProfile,
  type FoodTag,
  type GoalMode,
  type WorkoutKind,
} from "@poo-diary/shared";
import type {EntityManager} from "typeorm";
import {
  collectCycleContext,
  type CycleContext,
} from "./advice-context";

export interface QuestionSummary {
  bowel: number;
  loose: number;
  hard: number;
  pain: number;
  meals: number;
  workouts: number;
  workedOutToday: boolean;
}

export interface QuestionMeasurement {
  weightKg: number | null;
  skeletalMuscleKg: number | null;
  bodyFatKg: number | null;
  bodyFatPercent: number | null;
}

/**
 * 최근 식단 맥락. 값은 해당 태그가 들어간 끼니 수다.
 * - recentTags: 최근 48시간(2일) 안에 먹은 식단 태그
 * - topTags: 최근 7일 동안 자주 먹은 식단 태그 상위
 */
export interface QuestionMealsContext {
  recentTags: Partial<Record<FoodTag, number>>;
  topTags: Partial<Record<FoodTag, number>>;
}

/** 최근 7일 운동 종목별 세션 수와 운동한 날 수. */
export interface QuestionWorkoutContext {
  days: number;
  kinds: Partial<Record<WorkoutKind, number>>;
}

export type QuestionCycleContext = CycleContext;

export interface QuestionContext {
  goalMode: GoalMode;
  /** 프로필에 입력한 키·성별. 입력하지 않은 항목은 담지 않는다. */
  bodyProfile?: BodyProfile;
  summary: QuestionSummary;
  measurements: QuestionMeasurement[];
  meals?: QuestionMealsContext;
  workouts?: QuestionWorkoutContext;
  cycle?: QuestionCycleContext;
}

const HOUR = 3_600_000;
/** 최근 식단 태그로 따로 묶어 보여 줄 기간(시간). */
export const RECENT_MEAL_HOURS = 48;
/** 최근 48시간 안에 먹은 태그는 최대 8개까지 담는다. */
const RECENT_TAG_LIMIT = 8;
/** 최근 7일 상위 태그는 최대 6개까지 담는다. */
const TOP_TAG_LIMIT = 6;

const FOOD_TAG_ORDER = new Map<string, number>(
  FOOD_TAGS.map((tag, index) => [tag, index]),
);
const WORKOUT_KINDS: readonly WorkoutKind[] = [
  "strength",
  "climbing",
  "running",
  "cardio",
  "walking",
  "cycling",
  "swimming",
  "yoga",
  "pilates",
  "ball-sports",
  "volleyball",
  "other",
];
const WORKOUT_KIND_ORDER = new Map<string, number>(
  WORKOUT_KINDS.map((kind, index) => [kind, index]),
);

function rankedCounts<T extends string>(
  counts: Map<T, number>,
  limit: number,
  order: Map<string, number>,
): Partial<Record<T, number>> {
  return Object.fromEntries(
    [...counts]
      .sort(
        ([leftTag, left], [rightTag, right]) =>
          right - left ||
          (order.get(leftTag) ?? Number.MAX_SAFE_INTEGER) -
            (order.get(rightTag) ?? Number.MAX_SAFE_INTEGER),
      )
      .slice(0, limit),
  ) as Partial<Record<T, number>>;
}

interface FoodTagRow {
  mealKey: string;
  recordedAt: Date | string;
  tags: unknown;
}

interface WorkoutRow {
  kind: string;
  day: string;
}

function tagFrequencies(rows: FoodTagRow[], window: {now: Date}) {
  const recentCutoff = window.now.getTime() - RECENT_MEAL_HOURS * HOUR;
  const meals = new Map<string, {at: number; tags: Set<FoodTag>}>();
  for (const row of rows) {
    const at = new Date(row.recordedAt).getTime();
    const key = row.mealKey ?? String(at);
    const meal = meals.get(key) ?? {at, tags: new Set<FoodTag>()};
    if (Number.isFinite(at) && (!Number.isFinite(meal.at) || at > meal.at)) {
      meal.at = at;
    }
    if (Array.isArray(row.tags)) {
      for (const tag of row.tags) {
        if (
          typeof tag === "string" &&
          Object.prototype.hasOwnProperty.call(FOOD_TAG_META, tag)
        ) {
          meal.tags.add(tag as FoodTag);
        }
      }
    }
    meals.set(key, meal);
  }
  const weekly = new Map<FoodTag, number>();
  const recent = new Map<FoodTag, number>();
  for (const meal of meals.values()) {
    for (const tag of meal.tags) {
      weekly.set(tag, (weekly.get(tag) ?? 0) + 1);
      if (meal.at >= recentCutoff && meal.at <= window.now.getTime()) {
        recent.set(tag, (recent.get(tag) ?? 0) + 1);
      }
    }
  }
  return {
    recentTags: rankedCounts(recent, RECENT_TAG_LIMIT, FOOD_TAG_ORDER),
    topTags: rankedCounts(weekly, TOP_TAG_LIMIT, FOOD_TAG_ORDER),
  };
}

function workoutFrequencies(rows: WorkoutRow[]) {
  const kinds = new Map<WorkoutKind, number>();
  const days = new Set<string>();
  for (const row of rows) {
    if (!WORKOUT_KIND_ORDER.has(row.kind)) continue;
    const kind = row.kind as WorkoutKind;
    kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    if (row.day) days.add(row.day);
  }
  return {
    days: days.size,
    kinds: rankedCounts(kinds, WORKOUT_KINDS.length, WORKOUT_KIND_ORDER),
  };
}

/**
 * AI 질문에 함께 보내는 최근 식단·운동·주기 맥락을 모은다.
 * 사용자 식별 정보나 메뉴 이름은 담지 않고, 태그·종목별 횟수와 주기 단계만 비식별 요약으로 만든다.
 */
export async function collectQuestionContext(
  manager: EntityManager,
  userId: string,
  profile: {goalMode: GoalMode; cycleEnabled: boolean},
  window: {since: Date; now: Date; firstDay: string; today: string},
): Promise<Pick<QuestionContext, "meals" | "workouts" | "cycle">> {
  const [foodRows, workoutRows, cycle] = await Promise.all([
    manager.query<FoodTagRow[]>(
      `
      SELECT coalesce("mealGroupId"::text, date_trunc('minute', "recordedAt")::text) AS "mealKey",
             "recordedAt", tags
        FROM "food_entry"
       WHERE "mercuryUserId" = $1 AND "recordedAt" BETWEEN $2 AND $3
       ORDER BY "recordedAt" DESC, id DESC
    `,
      [userId, window.since, window.now],
    ),
    manager.query<WorkoutRow[]>(
      `
      SELECT kind, "workoutDate"::text AS day
        FROM "workout_session"
       WHERE "mercuryUserId" = $1 AND "workoutDate" BETWEEN $2 AND $3
    `,
      [userId, window.firstDay, window.today],
    ),
    profile.cycleEnabled
      ? collectCycleContext(manager, userId, window.today)
      : Promise.resolve(undefined),
  ]);
  return {
    meals: tagFrequencies(foodRows, window),
    workouts: workoutFrequencies(workoutRows),
    ...(cycle ? {cycle} : {}),
  };
}
