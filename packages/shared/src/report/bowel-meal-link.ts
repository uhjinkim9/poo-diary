import type { DiaryEntry, FoodEntry, FoodTag } from "../types/diary.types";
import type {
  BowelLinkedMeal,
  BowelMealLink,
  BowelMealLinkOptions,
} from "../types/poo-meal-link.types";
/**
 * 배변 기록에서 옮겨온 태그 전용 행의 메뉴 이름(diet-report.ts의
 * FOOD_LEGACY_TAG_MENU와 같은 값). 이 모듈은 node:test에서 바로 실행되므로
 * 확장자 없는 값 import 대신 문자열을 그대로 둔다.
 */
const LEGACY_TAG_MENU = "기존 식단 태그";

/**
 * 배변이 식단의 영향을 받는 것으로 보는 시간 창(시간).
 * 기존 식단 영향 분석(`apps/web/src/lib/foodCorrelation.ts`)과 같은 기준을 쓴다.
 */
export const BOWEL_MEAL_WINDOW = { minHours: 2, maxHours: 72 } as const;

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;

function kstParts(timestamp: number) {
  const shifted = new Date(timestamp + KST_OFFSET_MS);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return {
    hour: shifted.getUTCHours(),
    dateKey: `${shifted.getUTCFullYear()}-${month}-${day}`,
  };
}

/** 경과 시간을 "14시간 전"·"1일 3시간 전"처럼 읽기 쉬운 말로 바꾼다. */
export function formatElapsedHours(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0) return "";
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const restHours = Math.round(hours - days * 24);
    if (restHours >= 24) return `${days + 1}일 전`;
    return restHours > 0 ? `${days}일 ${restHours}시간 전` : `${days}일 전`;
  }
  const rounded = Math.round(hours * 10) / 10;
  const text = Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
  return `${text}시간 전`;
}

/**
 * 같은 분(minute)에 기록된 식단 행을 한 끼로 묶는다.
 * `buildDietReport`와 같은 기준이며, 메뉴 없이 태그만 남은 행(기존 배변 기록에서
 * 옮겨온 행)은 배변 시각을 그대로 갖고 있어 식사 시각으로 볼 수 없으므로 뺀다.
 */
function bucketFoods(foods: FoodEntry[]) {
  const buckets = new Map<
    number,
    { at: number; menus: Set<string>; tags: Set<FoodTag> }
  >();
  for (const food of foods ?? []) {
    const at = Date.parse(food.recordedAt);
    if (!Number.isFinite(at)) continue;
    const key = Math.floor(at / MINUTE_MS);
    const bucket =
      buckets.get(key) ?? { at, menus: new Set<string>(), tags: new Set<FoodTag>() };
    const menu = food.menu?.trim();
    if (menu && menu !== LEGACY_TAG_MENU) bucket.menus.add(menu);
    for (const tag of food.tags ?? []) bucket.tags.add(tag);
    buckets.set(key, bucket);
  }
  return [...buckets.values()].filter((bucket) => bucket.menus.size > 0);
}

function collectTags(meals: BowelLinkedMeal[]): FoodTag[] {
  const counts = new Map<FoodTag, number>();
  for (const meal of meals) {
    for (const tag of meal.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([tag]) => tag);
}

/**
 * 직전 배변을 찾기 위한 배변 시각 목록.
 * '배변 없음'으로 기록된 날의 기록은 실제 배변으로 치지 않으므로 빼고, 같은 시각은 한 번만 센다.
 */
function bowelTimeline(
  entries: DiaryEntry[] | undefined,
  noBowelMovementDates: Set<string>,
) {
  const times = new Set<number>();
  for (const entry of entries ?? []) {
    const at = Date.parse(entry.recordedAt);
    if (!Number.isFinite(at)) continue;
    if (noBowelMovementDates.has(kstParts(at).dateKey)) continue;
    times.add(at);
  }
  return [...times].sort((left, right) => left - right);
}

/** 정렬된 시각 목록에서 `target`보다 앞선 가장 늦은 시각. 없으면 null. */
function latestBefore(times: number[], target: number): number | null {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (times[mid] < target) low = mid + 1;
    else high = mid;
  }
  return low > 0 ? times[low - 1] : null;
}

/**
 * 일간 분석용: 하루의 배변 기록마다 그 배변에 관여했을 만한 식단을 연결한다.
 *
 * - 연결 시간 창은 `BOWEL_MEAL_WINDOW`(2시간 전 ~ 72시간 전)로 본다.
 *   배변 직전 2시간 안에 먹은 식단은 아직 배변에 반영되기 어려워 뺀다.
 * - 그중에서도 **직전 배변 이전에 먹은 식단은 빼고, 직전 배변 이후에 먹은 식단만** 연결한다.
 *   이미 앞선 배변으로 빠져나간 식단이 다음 배변에 다시 잡히지 않게 하기 위해서다.
 *   3일 넘게 배변이 없었다면 직전 배변 기준이 72시간 상한보다 앞서므로 72시간 전까지 본다.
 *   `'배변 없음'` 기록은 직전 배변으로 치지 않는다.
 * - 직전 배변은 `options.history`(전체 배변 기록)에서 찾는다. 하루치 목록만 넘기면
 *   그날 첫 배변의 직전 배변이 빠지므로, 화면에서는 전체 기록을 함께 넘긴다.
 * - 식단은 배변 기록과 가까운(경과가 짧은) 순으로 정렬한다.
 * - 배변 기록이 없으면 빈 배열을 돌려준다.
 */
export function buildBowelMealLinks(
  entries: DiaryEntry[],
  foods: FoodEntry[],
  options: BowelMealLinkOptions = {},
): BowelMealLink[] {
  const minHours = options.minHours ?? BOWEL_MEAL_WINDOW.minHours;
  const maxHours = options.maxHours ?? BOWEL_MEAL_WINDOW.maxHours;
  const meals = bucketFoods(foods);
  const timeline = bowelTimeline(
    options.history ?? entries,
    new Set(options.noBowelMovementDates ?? []),
  );

  const links: BowelMealLink[] = [];
  for (const entry of entries ?? []) {
    const bowelAt = Date.parse(entry.recordedAt);
    if (!Number.isFinite(bowelAt)) continue;
    const bowelDay = kstParts(bowelAt).dateKey;
    const previousPooAt = latestBefore(timeline, bowelAt);

    const linked: BowelLinkedMeal[] = [];
    for (const meal of meals) {
      const elapsedHours = (bowelAt - meal.at) / HOUR_MS;
      if (elapsedHours < minHours || elapsedHours > maxHours) continue;
      // 직전 배변(또는 그와 같은 시각)에 먹은 식단은 이미 그 배변 쪽 기록이다.
      if (previousPooAt !== null && meal.at <= previousPooAt) continue;
      const { hour, dateKey } = kstParts(meal.at);
      linked.push({
        recordedAt: new Date(meal.at).toISOString(),
        hour,
        dateKey,
        menus: [...meal.menus],
        tags: [...meal.tags],
        elapsedHours: Math.round(elapsedHours * 10) / 10,
        elapsedLabel: formatElapsedHours(elapsedHours),
        isPreviousDay: dateKey !== bowelDay,
      });
    }

    linked.sort((left, right) => left.elapsedHours - right.elapsedHours);

    links.push({
      bowelId: entry.id,
      recordedAt: entry.recordedAt,
      bristolType: entry.bristolType,
      hasPain: entry.hasPain,
      memo: entry.memo,
      previousPooRecordedAt:
        previousPooAt === null ? undefined : new Date(previousPooAt).toISOString(),
      meals: linked,
      tags: collectTags(linked),
    });
  }

  return links.sort(
    (left, right) => Date.parse(left.recordedAt) - Date.parse(right.recordedAt),
  );
}
