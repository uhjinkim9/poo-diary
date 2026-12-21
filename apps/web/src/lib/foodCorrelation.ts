import { BOWEL_MEAL_WINDOW } from "@poo-diary/shared";
import type { DiaryEntry, FoodCorrelation, FoodEntry, FoodTag } from "@poo-diary/shared";

// 배변을 유발하는 식사 직후 반응과 식단 자체의 관계를 구분하기 위한 분석 창이에요.
// 일간 분석의 배변-식단 연결(buildBowelMealLinks)도 같은 기준을 쓴다.
export const FOOD_EFFECT_WINDOW = BOWEL_MEAL_WINDOW;

const MIN_WINDOW_MS = FOOD_EFFECT_WINDOW.minHours * 3_600_000;
const MAX_WINDOW_MS = FOOD_EFFECT_WINDOW.maxHours * 3_600_000;

type TagOccurrence = {timestamp: number; order: number};

function timestampBound(occurrences: TagOccurrence[], timestamp: number, inclusive: boolean) {
  let left = 0;
  let right = occurrences.length;
  while (left < right) {
    const middle = left + Math.floor((right - left) / 2);
    const value = occurrences[middle].timestamp;
    if (value < timestamp || (inclusive && value === timestamp)) {
      left = middle + 1;
    } else {
      right = middle;
    }
  }
  return left;
}

// A range minimum preserves the original food/tag order for equal counts
// without scanning all occurrences inside each matching time window.
function indexFoodTags(foods: FoodEntry[]) {
  const byTag = new Map<FoodTag, TagOccurrence[]>();
  let order = 0;
  for (const food of foods) {
    const timestamp = new Date(food.recordedAt).getTime();
    if (!Number.isFinite(timestamp)) continue;
    for (const tag of food.tags) {
      const occurrence = {timestamp, order: order++};
      const occurrences = byTag.get(tag);
      if (occurrences) occurrences.push(occurrence);
      else byTag.set(tag, [occurrence]);
    }
  }
  return [...byTag].map(([tag, occurrences]) => {
    occurrences.sort((a, b) => a.timestamp - b.timestamp);
    const size = occurrences.length;
    const rangeMin = new Array<number>(size * 2);
    occurrences.forEach((occurrence, index) => { rangeMin[size + index] = occurrence.order; });
    for (let index = size - 1; index > 0; index--) {
      rangeMin[index] = Math.min(rangeMin[index * 2], rangeMin[index * 2 + 1]);
    }
    return {tag, occurrences, rangeMin};
  });
}

export function calcFoodCorrelations(
  entries: DiaryEntry[],
  foods: FoodEntry[],
): FoodCorrelation[] {
  if (entries.length === 0) return [];
  const foodIndex = indexFoodTags(foods);
  const map = new Map<FoodTag, {
    bristolSum: number; painCount: number; count: number; entryIndex: number; order: number;
  }>();
  entries.forEach((entry, entryIndex) => {
    const directTags = new Set(entry.foods ?? []);
    const addTag = (tag: FoodTag, order: number) => {
      const current = map.get(tag) ?? {bristolSum: 0, painCount: 0, count: 0, entryIndex, order};
      current.bristolSum += entry.bristolType;
      current.painCount += entry.hasPain ? 1 : 0;
      current.count++;
      map.set(tag, current);
    };
    let order = 0;
    directTags.forEach((tag) => addTag(tag, order++));

    const bowelAt = new Date(entry.recordedAt).getTime();
    if (!Number.isFinite(bowelAt)) return;
    for (const {tag, occurrences, rangeMin} of foodIndex) {
      if (directTags.has(tag)) continue;
      const size = occurrences.length;
      let left = timestampBound(occurrences, bowelAt - MAX_WINDOW_MS, false) + size;
      let right = timestampBound(occurrences, bowelAt - MIN_WINDOW_MS, true) + size;
      if (left >= right) continue;

      let firstOrder = Infinity;
      while (left < right) {
        if (left % 2 === 1) firstOrder = Math.min(firstOrder, rangeMin[left++]);
        if (right % 2 === 1) firstOrder = Math.min(firstOrder, rangeMin[--right]);
        left = Math.floor(left / 2);
        right = Math.floor(right / 2);
      }
      addTag(tag, directTags.size + firstOrder);
    }
  });
  return [...map.entries()]
    .sort(([, a], [, b]) => b.count - a.count || a.entryIndex - b.entryIndex || a.order - b.order)
    .map(([food, value]) => ({
      food,
      count: value.count,
      avgBristolType: Math.round((value.bristolSum / value.count) * 10) / 10,
      painRate: Math.round((value.painCount / value.count) * 100) / 100,
    }));
}
