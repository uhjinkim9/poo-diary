import { BOWEL_MEAL_WINDOW } from "@poo-diary/shared";
import type { DiaryEntry, FoodCorrelation, FoodEntry, FoodTag } from "@poo-diary/shared";

// 배변을 유발하는 식사 직후 반응과 식단 자체의 관계를 구분하기 위한 분석 창이에요.
// 일간 분석의 배변-식단 연결(buildBowelMealLinks)도 같은 기준을 쓴다.
export const FOOD_EFFECT_WINDOW = BOWEL_MEAL_WINDOW;

const MIN_WINDOW_MS = FOOD_EFFECT_WINDOW.minHours * 3_600_000;
const MAX_WINDOW_MS = FOOD_EFFECT_WINDOW.maxHours * 3_600_000;

/** 이상 반응으로 보는 브리스톨 유형 경계. 6형 이상은 묽은 변, 2형 이하는 단단한 변이에요. */
const LOOSE_BRISTOL = 6;
const HARD_BRISTOL = 2;
/** 이상 반응 비율을 믿고 정렬에 쓰기 위한 최소 배변 연결 횟수. 충분한 기록이 있으면 2회 이상을 먼저 보여 준다. */
export const MIN_TRIGGER_SAMPLE = 2;
/** 표본이 적을 때 이상 반응 비율을 전체 기준 비율 쪽으로 끌어당기는 가상 표본 수. */
const PRIOR_SAMPLE = 2;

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

/** 배변 기록의 이상 반응 여부. 통증이 있거나 묽은 변(6형 이상)·단단한 변(2형 이하)이면 이상 반응으로 본다. */
function isAdverse(entry: DiaryEntry) {
  return entry.hasPain || entry.bristolType >= LOOSE_BRISTOL || entry.bristolType <= HARD_BRISTOL;
}

/** 최소 표본(2회) 이상 모인 태그를 앞에 둔다. 표본이 부족한 태그는 같은 조건이면 뒤로 밀린다. */
function sampleTier(count: number) {
  return count >= MIN_TRIGGER_SAMPLE ? 0 : 1;
}

export function calcFoodCorrelations(
  entries: DiaryEntry[],
  foods: FoodEntry[],
): FoodCorrelation[] {
  if (entries.length === 0) return [];
  const foodIndex = indexFoodTags(foods);
  const map = new Map<FoodTag, {
    bristolSum: number; painCount: number; adverseCount: number;
    count: number; entryIndex: number; order: number;
  }>();
  let firstEntryAt = Infinity;
  let lastEntryAt = -Infinity;
  let adverseEntries = 0;
  entries.forEach((entry, entryIndex) => {
    const adverse = isAdverse(entry);
    if (adverse) adverseEntries++;
    const directTags = new Set(entry.foods ?? []);
    const addTag = (tag: FoodTag, order: number) => {
      const current = map.get(tag) ?? {
        bristolSum: 0, painCount: 0, adverseCount: 0, count: 0, entryIndex, order,
      };
      current.bristolSum += entry.bristolType;
      current.painCount += entry.hasPain ? 1 : 0;
      current.adverseCount += adverse ? 1 : 0;
      current.count++;
      map.set(tag, current);
    };
    let order = 0;
    directTags.forEach((tag) => addTag(tag, order++));

    const bowelAt = new Date(entry.recordedAt).getTime();
    if (!Number.isFinite(bowelAt)) return;
    if (bowelAt < firstEntryAt) firstEntryAt = bowelAt;
    if (bowelAt > lastEntryAt) lastEntryAt = bowelAt;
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

  // 배변과 연결될 수 있었던 식단 기록(첫 배변 72시간 전 ~ 마지막 배변 2시간 전)에서
  // 각 태그가 등장한 전체 횟수. 밥·물처럼 늘 먹는 태그는 이 횟수 대비 배변 연결 횟수가 낮아
  // 단순 빈도만으로는 상위에 오르지 않게 된다.
  const exposureLow = firstEntryAt - MAX_WINDOW_MS;
  const exposureHigh = lastEntryAt - MIN_WINDOW_MS;
  const exposures = new Map<FoodTag, number>();
  if (exposureLow <= exposureHigh) {
    for (const {tag, occurrences} of foodIndex) {
      // timestampBound(inclusive=false)는 timestamp보다 작은 개수(첫 포함 위치),
      // inclusive=true는 timestamp 이하 개수(마지막 포함 위치 다음)를 돌려준다.
      const from = timestampBound(occurrences, exposureLow, false);
      const to = timestampBound(occurrences, exposureHigh, true);
      if (to > from) exposures.set(tag, to - from);
    }
  }

  const baseAdverseRate = adverseEntries / entries.length;
  return [...map.entries()]
    .map(([food, value]) => {
      const exposureCount = exposures.get(food) ?? 0;
      // 섭취 기록이 없으면(배변 일지에 직접 남긴 태그 등) 연결 비율을 알 수 없으므로 1로 둔다.
      const linkRate = exposureCount > 0 ? Math.min(1, value.count / exposureCount) : 1;
      // 표본이 적을수록 전체 기준 비율 쪽으로 줄여, 한 번의 기록이 100%로 튀지 않게 한다.
      const smoothedAdverseRate =
        (value.adverseCount + PRIOR_SAMPLE * baseAdverseRate) / (value.count + PRIOR_SAMPLE);
      return {
        food, value, exposureCount,
        // 위험도: (보정한) 이상 반응 비율 × 섭취 대비 배변 연결 비율
        score: smoothedAdverseRate * linkRate,
      };
    })
    .sort((left, right) =>
      sampleTier(left.value.count) - sampleTier(right.value.count) ||
      right.score - left.score ||
      right.value.count - left.value.count ||
      left.value.entryIndex - right.value.entryIndex ||
      left.value.order - right.value.order,
    )
    .map(({food, value, exposureCount, score}) => ({
      food,
      count: value.count,
      avgBristolType: Math.round((value.bristolSum / value.count) * 10) / 10,
      painRate: Math.round((value.painCount / value.count) * 100) / 100,
      exposureCount,
      adverseCount: value.adverseCount,
      adverseRate: Math.round((value.adverseCount / value.count) * 100) / 100,
      riskScore: Math.round(score * 1000) / 1000,
    }));
}
