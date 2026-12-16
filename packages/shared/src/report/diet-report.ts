import type { FoodEntry, FoodTag, WorkoutSession } from "../types/diary.types";
import type {
  BuildDietReportOptions,
  DietBalanceGroupMeta,
  DietBalanceItem,
  DietMeal,
  DietReport,
  DietReportWarning,
  LateNightSummary,
  WorkoutVolumeReport,
} from "../types/diet-report.types";

/**
 * 식단 밸런스 묶음 정의. FOOD_TAG_META의 26개 태그를 다이어트 관점의 7묶음으로
 * 묶는다. 어느 묶음에도 속하지 않는 태그(국물·매운맛·짠맛·견과·수분·기름진 음식)는
 * 비율 계산에서 빠지지만 태그별 횟수는 각 끼니 기록에 그대로 남는다.
 */
export const DIET_BALANCE_GROUPS: readonly DietBalanceGroupMeta[] = [
  {
    key: "protein",
    label: "단백질",
    emoji: "🥩",
    tags: ["meat", "fish", "eggs", "dairy", "legumes"],
    positive: true,
  },
  {
    key: "vegetable",
    label: "채소·식이섬유",
    emoji: "🥗",
    tags: ["vegetables", "fruits", "fiber", "fermented"],
    positive: true,
  },
  {
    key: "carb",
    label: "밥·면·빵",
    emoji: "🍚",
    tags: ["rice", "bread", "noodles"],
    positive: false,
  },
  {
    key: "processed",
    label: "가공·튀김",
    emoji: "🍟",
    tags: ["processed", "fried"],
    positive: false,
  },
  {
    key: "sweets",
    label: "단 음식·디저트",
    emoji: "🍰",
    tags: ["sugary", "dessert", "carbonated", "sugar-substitute"],
    positive: false,
  },
  {
    key: "alcohol",
    label: "알코올",
    emoji: "🍺",
    tags: ["alcohol"],
    positive: false,
  },
  {
    key: "caffeine",
    label: "카페인",
    emoji: "☕",
    tags: ["caffeine"],
    positive: false,
  },
];

/**
 * 배변 기록에서 옮겨온 태그 전용 행의 메뉴 이름.
 * API의 FoodService.LEGACY_TAG_MENU와 같은 값이며, 이 행들은 배변 기록 시각을
 * 그대로 갖고 있어 식사 시각으로 볼 수 없다.
 */
export const FOOD_LEGACY_TAG_MENU = "기존 식단 태그";

/** 야식 기본 시간대(한국 시간). 22시부터 새벽 4시 전까지. */
export const LATE_NIGHT_WINDOW = { startHour: 22, endHour: 4 } as const;

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;

function kstParts(timestamp: number) {
  const shifted = new Date(timestamp + KST_OFFSET_MS);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return {
    hour: shifted.getUTCHours(),
    dateKey: `${shifted.getUTCFullYear()}-${month}-${day}`,
  };
}

function isLateNightHour(hour: number, startHour: number, endHour: number) {
  if (startHour === endHour) return false;
  if (startHour < endHour) return hour >= startHour && hour < endHour;
  return hour >= startHour || hour < endHour;
}

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function rate(part: number, total: number) {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 1000;
}

/**
 * 같은 분(minute)에 기록된 식단 행을 한 끼로 묶는다.
 * `create`/`updateGroup`이 한 끼의 모든 행에 같은 recordedAt을 넣고, 앱의 최근 식단
 * 목록도 recordedAt으로 묶어 보여주기 때문에 같은 기준을 쓴다.
 */
function bucketFoods(foods: FoodEntry[]) {
  const buckets = new Map<
    number,
    { at: number; menus: Set<string>; tags: Set<FoodTag> }
  >();
  for (const food of foods) {
    const at = Date.parse(food.recordedAt);
    if (!Number.isFinite(at)) continue;
    const key = Math.floor(at / MINUTE_MS);
    const bucket = buckets.get(key) ?? { at, menus: new Set<string>(), tags: new Set<FoodTag>() };
    const menu = food.menu?.trim();
    if (menu && menu !== FOOD_LEGACY_TAG_MENU) bucket.menus.add(menu);
    for (const tag of food.tags ?? []) bucket.tags.add(tag);
    buckets.set(key, bucket);
  }
  return buckets;
}

function weekStartOf(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return dateKey;
  const date = new Date(Date.UTC(year, month - 1, day));
  const offset = (date.getUTCDay() + 6) % 7; // 월요일 = 0
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

function buildWorkoutReport(workouts: WorkoutSession[]): WorkoutVolumeReport {
  const days = new Set<string>();
  const weekly = new Map<string, { volumeKg: number; days: Set<string>; setCount: number }>();
  const exercises = new Map<string, { volumeKg: number; setCount: number }>();
  let setCount = 0;
  let volumeKg = 0;
  let repCount = 0;

  for (const workout of workouts) {
    if (workout.workoutDate) days.add(workout.workoutDate);
    const weekKey = weekStartOf(workout.workoutDate);
    const week = weekly.get(weekKey) ?? { volumeKg: 0, days: new Set<string>(), setCount: 0 };
    week.days.add(workout.workoutDate);

    for (const set of workout.strengthSets ?? []) {
      const reps = Number(set.reps);
      const weight = set.weightKg === null || set.weightKg === undefined ? 0 : Number(set.weightKg);
      const safeReps = Number.isFinite(reps) && reps > 0 ? reps : 0;
      const safeWeight = Number.isFinite(weight) && weight > 0 ? weight : 0;

      setCount += 1;
      repCount += safeReps;
      week.setCount += 1;

      const name = set.exercise?.trim();
      if (name) {
        const current = exercises.get(name) ?? { volumeKg: 0, setCount: 0 };
        current.setCount += 1;
        current.volumeKg += safeWeight * safeReps;
        exercises.set(name, current);
      }

      if (safeWeight > 0 && safeReps > 0) {
        volumeKg += safeWeight * safeReps;
        week.volumeKg += safeWeight * safeReps;
      }
    }
    weekly.set(weekKey, week);
  }

  return {
    workoutDays: days.size,
    sessions: workouts.length,
    setCount,
    volumeKg: Math.round(volumeKg),
    repCount,
    weekly: [...weekly.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([weekStart, value]) => ({
        weekStart,
        volumeKg: Math.round(value.volumeKg),
        workoutDays: value.days.size,
        setCount: value.setCount,
      })),
    topExercises: [...exercises.entries()]
      .map(([exercise, value]) => ({
        exercise,
        volumeKg: Math.round(value.volumeKg),
        setCount: value.setCount,
      }))
      .sort((left, right) => right.volumeKg - left.volumeKg || right.setCount - left.setCount)
      .slice(0, 5),
  };
}

function percentText(value: number) {
  return `${Math.round(value * 100)}%`;
}

function buildWarnings(
  report: Pick<DietReport, "lateNight" | "balance" | "workout" | "taggedMeals">,
  minTaggedMeals: number,
): DietReportWarning[] {
  const warnings: DietReportWarning[] = [];
  const { lateNight, balance, workout } = report;
  const group = (key: string) => balance.find((item) => item.key === key);

  if (lateNight.totalMeals > 0) {
    if (lateNight.count === 0) {
      warnings.push({
        tone: "good",
        emoji: "🌙",
        title: "야식 없이 잘 지켰어요",
        message: `${lateNight.windowStartHour}시~새벽 ${lateNight.windowEndHour}시 사이 식사 기록이 없어요.`,
      });
    } else if (lateNight.count >= 3 && lateNight.rate >= 0.3) {
      warnings.push({
        tone: "warn",
        emoji: "🌙",
        title: "야식이 잦아요",
        message: `전체 ${lateNight.totalMeals}끼 중 ${lateNight.count}끼(${percentText(lateNight.rate)})가 야식이에요. 야식은 다음 날 아침 식욕과 수면의 질을 흔들 수 있어요.`,
      });
    } else {
      warnings.push({
        tone: "info",
        emoji: "🌙",
        title: `야식 ${lateNight.count}회`,
        message: `전체 ${lateNight.totalMeals}끼 중 ${percentText(lateNight.rate)}를 차지해요. 늦은 식사 뒤에는 물을 한 잔 더 챙겨보세요.`,
      });
    }
  }

  if (report.taggedMeals >= minTaggedMeals) {
    const vegetable = group("vegetable");
    const protein = group("protein");
    const processed = group("processed");
    const sweets = group("sweets");
    const alcohol = group("alcohol");

    if (vegetable && vegetable.rate < 0.34) {
      warnings.push({
        tone: "warn",
        emoji: "🥗",
        title: "채소·식이섬유가 부족해요",
        message: `태그가 붙은 ${report.taggedMeals}끼 중 ${percentText(vegetable.rate)}에만 채소·과일·식이섬유가 있었어요. 한 끼에 채소 한 접시를 더해보세요.`,
      });
    } else if (vegetable && vegetable.rate >= 0.6) {
      warnings.push({
        tone: "good",
        emoji: "🥗",
        title: "채소를 잘 챙기고 있어요",
        message: `태그가 붙은 끼니의 ${percentText(vegetable.rate)}에 채소·과일·식이섬유가 들어 있었어요.`,
      });
    }

    if (protein && protein.rate < 0.34) {
      warnings.push({
        tone: "info",
        emoji: "🥩",
        title: "단백질을 조금 더",
        message: `단백질 태그가 붙은 끼니는 ${percentText(protein.rate)}예요. 근력 운동을 하는 날은 한 끼에 손바닥 크기 단백질을 더해보세요.`,
      });
    }

    if (processed && processed.rate >= 0.25) {
      warnings.push({
        tone: "warn",
        emoji: "🍟",
        title: "가공·튀김 음식이 많아요",
        message: `전체 끼니의 ${percentText(processed.rate)}가 가공식품이나 튀김 태그를 달고 있어요. 주 1~2회로 줄여보면 좋아요.`,
      });
    }

    if (alcohol && alcohol.mealCount > 0) {
      warnings.push({
        tone: "info",
        emoji: "🍺",
        title: `술자리 기록 ${alcohol.mealCount}회`,
        message: "술을 마신 날은 다음 날 아침 식사와 수분 섭취를 조금 더 챙겨보세요.",
      });
    }

    if (sweets && sweets.rate >= 0.4) {
      warnings.push({
        tone: "info",
        emoji: "🍰",
        title: "단 음식이 자주 나와요",
        message: `전체 끼니의 ${percentText(sweets.rate)}에 단 음식·디저트·탄산이 함께 기록됐어요. 식후 디저트를 주 2회로 정해두는 방법이 있어요.`,
      });
    }
  }

  if (workout.sessions === 0) {
    warnings.push({
      tone: "warn",
      emoji: "💪",
      title: "운동 기록이 없어요",
      message: "기록이 없는 기간이에요. 짧은 걷기라도 남기면 추이를 함께 볼 수 있어요.",
    });
  } else {
    const lastTwo = workout.weekly.slice(-2);
    const [previous, latest] = lastTwo.length === 2 ? lastTwo : [undefined, lastTwo[0]];
    if (previous && latest && previous.volumeKg > 0) {
      if (latest.volumeKg >= previous.volumeKg * 1.2) {
        warnings.push({
          tone: "good",
          emoji: "📈",
          title: "근력 볼륨이 늘었어요",
          message: `직전 주 ${previous.volumeKg.toLocaleString("ko-KR")}kg → 이번 주 ${latest.volumeKg.toLocaleString("ko-KR")}kg으로 늘었어요.`,
        });
      } else if (latest.volumeKg > 0 && latest.volumeKg <= previous.volumeKg * 0.7) {
        warnings.push({
          tone: "info",
          emoji: "📉",
          title: "이번 주 볼륨이 줄었어요",
          message: `직전 주 ${previous.volumeKg.toLocaleString("ko-KR")}kg에서 ${latest.volumeKg.toLocaleString("ko-KR")}kg으로 줄었어요. 회복이 필요한 주였는지 함께 살펴보세요.`,
        });
      }
    }
  }

  return warnings;
}

/**
 * 다이어트·야식 셀프 리포트. 이미 화면이 받아 둔 식단·운동 기록을 그대로 계산하므로
 * DB 스키마나 API 변경 없이 동작한다.
 */
export function buildDietReport(
  input: { foods: FoodEntry[]; workouts: WorkoutSession[] },
  options: BuildDietReportOptions = {},
): DietReport {
  const startHour = options.lateNightStartHour ?? LATE_NIGHT_WINDOW.startHour;
  const endHour = options.lateNightEndHour ?? LATE_NIGHT_WINDOW.endHour;
  const recentLimit = options.recentLateNightLimit ?? 5;
  const minTaggedMeals = options.minTaggedMealsForWarnings ?? 3;

  const buckets = bucketFoods(input.foods ?? []);
  const meals: DietMeal[] = [];
  let tagOnlyRecords = 0;

  for (const bucket of buckets.values()) {
    if (bucket.menus.size === 0) {
      if (bucket.tags.size > 0) tagOnlyRecords += 1;
      continue;
    }
    const { hour, dateKey } = kstParts(bucket.at);
    meals.push({
      recordedAt: new Date(bucket.at).toISOString(),
      hour,
      dateKey,
      menus: [...bucket.menus],
      tags: [...bucket.tags],
      isLateNight: isLateNightHour(hour, startHour, endHour),
    });
  }

  meals.sort((left, right) => right.recordedAt.localeCompare(left.recordedAt));

  const lateNightMeals = meals.filter((meal) => meal.isLateNight);
  const lateNight: LateNightSummary = {
    count: lateNightMeals.length,
    totalMeals: meals.length,
    rate: rate(lateNightMeals.length, meals.length),
    dayCount: new Set(lateNightMeals.map((meal) => meal.dateKey)).size,
    recent: lateNightMeals.slice(0, recentLimit),
    windowStartHour: startHour,
    windowEndHour: endHour,
  };

  const taggedMeals = meals.filter((meal) => meal.tags.length > 0).length;
  const balance: DietBalanceItem[] = DIET_BALANCE_GROUPS.map((group) => {
    let mealCount = 0;
    const tagCounts = new Map<FoodTag, number>();
    for (const meal of meals) {
      let matched = false;
      for (const tag of meal.tags) {
        if (!group.tags.includes(tag)) continue;
        matched = true;
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
      if (matched) mealCount += 1;
    }
    return {
      key: group.key,
      label: group.label,
      emoji: group.emoji,
      positive: group.positive,
      mealCount,
      rate: rate(mealCount, meals.length),
      tagCounts: [...tagCounts.entries()]
        .sort((left, right) => right[1] - left[1])
        .map(([tag, count]) => ({ tag, count })),
    };
  });

  const workout = buildWorkoutReport(input.workouts ?? []);
  const warnings = buildWarnings(
    { lateNight, balance, workout, taggedMeals },
    minTaggedMeals,
  );

  return {
    totalMeals: meals.length,
    taggedMeals,
    tagOnlyRecords,
    lateNight,
    balance,
    workout,
    warnings,
  };
}
