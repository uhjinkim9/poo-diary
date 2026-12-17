import { BOWEL_MEAL_WINDOW } from "@poo-diary/shared";
import type { DiaryEntry, FoodCorrelation, FoodEntry, FoodTag } from "@poo-diary/shared";

// 배변을 유발하는 식사 직후 반응과 식단 자체의 관계를 구분하기 위한 분석 창이에요.
// 일간 분석의 배변-식단 연결(buildBowelMealLinks)도 같은 기준을 쓴다.
export const FOOD_EFFECT_WINDOW = BOWEL_MEAL_WINDOW;

function tagsBeforeBowel(entry: DiaryEntry, foods: FoodEntry[]) {
  const tags = new Set<FoodTag>(entry.foods ?? []);
  const bowelAt = new Date(entry.recordedAt).getTime();
  if (!Number.isFinite(bowelAt)) return tags;

  foods.forEach((food) => {
    const foodAt = new Date(food.recordedAt).getTime();
    const elapsedHours = (bowelAt - foodAt) / 3_600_000;
    if (
      elapsedHours >= FOOD_EFFECT_WINDOW.minHours &&
      elapsedHours <= FOOD_EFFECT_WINDOW.maxHours
    ) {
      food.tags.forEach((tag) => tags.add(tag));
    }
  });
  return tags;
}

export function calcFoodCorrelations(
  entries: DiaryEntry[],
  foods: FoodEntry[],
): FoodCorrelation[] {
  const map = new Map<FoodTag, { bristolSum: number; painCount: number; count: number }>();
  entries.forEach((entry) => {
    tagsBeforeBowel(entry, foods).forEach((food) => {
      const current = map.get(food) ?? { bristolSum: 0, painCount: 0, count: 0 };
      map.set(food, {
        bristolSum: current.bristolSum + entry.bristolType,
        painCount: current.painCount + (entry.hasPain ? 1 : 0),
        count: current.count + 1,
      });
    });
  });
  return [...map.entries()]
    .map(([food, value]) => ({
      food,
      count: value.count,
      avgBristolType: Math.round((value.bristolSum / value.count) * 10) / 10,
      painRate: Math.round((value.painCount / value.count) * 100) / 100,
    }))
    .sort((left, right) => right.count - left.count);
}
