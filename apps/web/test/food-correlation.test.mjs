import assert from "node:assert/strict";
import test from "node:test";
import {
  calcFoodCorrelations,
  FOOD_EFFECT_WINDOW,
  MIN_TRIGGER_SAMPLE,
} from "../dist-test/foodCorrelation.js";

const hour = 3_600_000;
const day = 24 * hour;
const base = Date.parse("2026-12-21T12:00:00+09:00");
const at = (offset) => new Date(base + offset).toISOString();
const PRIOR_SAMPLE = 2;

function isAdverse(entry) {
  return entry.hasPain || entry.bristolType >= 6 || entry.bristolType <= 2;
}

// 창 안의 식단을 모두 훑는 단순 구현. 빠른 구현이 같은 결과를 내는지 비교하는 기준이다.
function reference(entries, foods) {
  const minMs = FOOD_EFFECT_WINDOW.minHours * hour;
  const maxMs = FOOD_EFFECT_WINDOW.maxHours * hour;
  const totals = new Map();
  let firstAt = Infinity;
  let lastAt = -Infinity;
  let adverseEntries = 0;
  entries.forEach((entry) => {
    const adverse = isAdverse(entry);
    if (adverse) adverseEntries++;
    const seen = new Set();
    const add = (tag) => { seen.add(tag); };
    for (const tag of entry.foods ?? []) add(tag);
    const bowelAt = Date.parse(entry.recordedAt);
    if (Number.isFinite(bowelAt)) {
      firstAt = Math.min(firstAt, bowelAt);
      lastAt = Math.max(lastAt, bowelAt);
      for (const meal of foods) {
        const mealAt = Date.parse(meal.recordedAt);
        if (!Number.isFinite(mealAt)) continue;
        if (mealAt >= bowelAt - maxMs && mealAt <= bowelAt - minMs) {
          for (const tag of meal.tags) add(tag);
        }
      }
    }
    for (const tag of seen) {
      const value = totals.get(tag) ?? {sum: 0, pain: 0, adverse: 0, count: 0};
      value.sum += entry.bristolType;
      value.pain += entry.hasPain ? 1 : 0;
      value.adverse += adverse ? 1 : 0;
      value.count++;
      totals.set(tag, value);
    }
  });
  const exposureLow = firstAt - maxMs;
  const exposureHigh = lastAt - minMs;
  const exposures = new Map();
  if (exposureLow <= exposureHigh) {
    for (const meal of foods) {
      const mealAt = Date.parse(meal.recordedAt);
      if (!Number.isFinite(mealAt)) continue;
      if (mealAt < exposureLow || mealAt > exposureHigh) continue;
      for (const tag of meal.tags) exposures.set(tag, (exposures.get(tag) ?? 0) + 1);
    }
  }
  const baseRate = adverseEntries / entries.length;
  return [...totals]
    .map(([food, value], index) => {
      const exposureCount = exposures.get(food) ?? 0;
      const linkRate = exposureCount > 0 ? Math.min(1, value.count / exposureCount) : 1;
      const smoothed = (value.adverse + PRIOR_SAMPLE * baseRate) / (value.count + PRIOR_SAMPLE);
      return {food, value, index, exposureCount, score: smoothed * linkRate};
    })
    .sort((left, right) =>
      (left.value.count >= MIN_TRIGGER_SAMPLE ? 0 : 1) - (right.value.count >= MIN_TRIGGER_SAMPLE ? 0 : 1) ||
      right.score - left.score ||
      right.value.count - left.value.count ||
      left.index - right.index,
    )
    .map(({food, value, exposureCount, score}) => ({
      food,
      count: value.count,
      avgBristolType: Math.round((value.sum / value.count) * 10) / 10,
      painRate: Math.round((value.pain / value.count) * 100) / 100,
      exposureCount,
      adverseCount: value.adverse,
      adverseRate: Math.round((value.adverse / value.count) * 100) / 100,
      riskScore: Math.round(score * 1000) / 1000,
    }));
}

const entry = (offset, bristolType, hasPain = false, foods = []) => ({
  recordedAt: at(offset), bristolType, hasPain, foods,
});
const meal = (offset, tags) => ({recordedAt: at(offset), tags});

test("preserves inclusive boundaries, ignores invalid timestamps and counts exposures inside the window", () => {
  const entries = [
    {recordedAt: at(0), foods: ["water", "water"], bristolType: 4, hasPain: false},
    {recordedAt: "invalid", foods: ["coffee"], bristolType: 2, hasPain: true},
  ];
  const {minHours, maxHours} = FOOD_EFFECT_WINDOW;
  const foods = [
    {recordedAt: at(-minHours * hour), tags: ["spicy", "meat"]},
    {recordedAt: at(-maxHours * hour - 1), tags: ["fried"]},
    {recordedAt: at(-maxHours * hour), tags: ["fiber", "water"]},
    {recordedAt: at(-minHours * hour + 1), tags: ["greasy"]},
    {recordedAt: "invalid", tags: ["snack"]},
  ];
  const result = calcFoodCorrelations(entries, foods);
  assert.deepEqual(result, reference(entries, foods));
  // 이상 반응이었던 한 번의 기록(커피)이 표본 1회여도 가장 위에 오고,
  // 창 경계(정확히 2·72시간 전)에 걸친 태그만 연결된다. 창 밖 태그(fried)와 유효하지 않은 기록은 빠진다.
  assert.deepEqual(result.map(({food}) => food), ["coffee", "water", "spicy", "meat", "fiber"]);
  assert.deepEqual(result[0], {
    food: "coffee", count: 1, avgBristolType: 2, painRate: 1,
    exposureCount: 0, adverseCount: 1, adverseRate: 1, riskScore: 0.667,
  });
  assert.deepEqual(result[1], {
    food: "water", count: 1, avgBristolType: 4, painRate: 0,
    exposureCount: 1, adverseCount: 0, adverseRate: 0, riskScore: 0.333,
  });
});

test("matches the full scan on unsorted overlapping windows and repeated tags", () => {
  const tags = ["fiber", "meat", "water", "spicy", "alcohol", "fish"];
  for (let seed = 1; seed <= 30; seed++) {
    const entries = Array.from({length: 47}, (_, i) => ({
      recordedAt: at(((i * 173 + seed * 13) % 290 - 100) * hour),
      foods: i % 5 === 0 ? [tags[(i + seed) % tags.length]] : [],
      bristolType: i % 7 + 1,
      hasPain: (i + seed) % 3 === 0,
    }));
    const foods = Array.from({length: 101}, (_, i) => ({
      recordedAt: at(((i * 97 + seed * 11) % 350 - 170) * hour),
      tags: [tags[i % tags.length], tags[(i + seed) % tags.length]],
    }));
    assert.deepEqual(calcFoodCorrelations(entries, foods), reference(entries, foods));
  }
});

test("ranks a rare trigger above staples like rice and water eaten every day", () => {
  // 4일 간격 6번의 배변. 날마다 아침 9시에 밥·물을 먹고, 4·8·16일차에는 매운 음식도 먹었다.
  const entries = [0, 4, 8, 12, 16, 20].map((d, i) => entry(d * day, i === 1 || i === 2 || i === 4 ? 6 : 4, i === 1 || i === 2 || i === 4));
  const foods = [];
  for (let d = 0; d <= 20; d++) foods.push(meal(d * day - 3 * hour, ["rice", "water"]));
  for (const d of [4, 8, 16]) foods.push(meal(d * day - 4 * hour, ["spicy"]));

  const result = calcFoodCorrelations(entries, foods);
  assert.deepEqual(result, reference(entries, foods));
  assert.deepEqual(result.map(({food}) => food), ["spicy", "rice", "water"]);
  const [spicy, rice] = result;
  assert.equal(spicy.count, 3);
  assert.equal(spicy.adverseCount, 3);
  assert.equal(spicy.exposureCount, 3);
  assert.equal(spicy.adverseRate, 1);
  assert.equal(rice.count, 6);
  assert.equal(rice.adverseCount, 3);
  assert.equal(rice.exposureCount, 21);
  assert.ok(spicy.riskScore > rice.riskScore);
});

test("prefers tags with at least two linked records over a single observation once records exist", () => {
  const entries = [
    entry(0, 6, true, ["alcohol"]),
    entry(4 * day, 4, false, ["dairy"]),
    entry(8 * day, 4, false, ["dairy"]),
  ];
  const result = calcFoodCorrelations(entries, []);
  assert.deepEqual(result, reference(entries, []));
  assert.deepEqual(result.map(({food}) => food), ["dairy", "alcohol"]);
  const [dairy, alcohol] = result;
  assert.equal(alcohol.adverseRate, 1);
  assert.ok(alcohol.riskScore > dairy.riskScore);
  assert.equal(dairy.exposureCount, 0);
  assert.equal(dairy.adverseRate, 0);
});

test("dampens a tag eaten often but linked to bowels rarely compared with the same record linked every time", () => {
  const entries = [
    entry(0, 6, true),
    entry(4 * day, 6, true),
    entry(8 * day, 4, false),
    entry(12 * day, 4, false),
  ];
  const foods = [
    // 배변 두 번과만 연결된 카페인: 섭취 2회 모두 연결
    meal(-3 * hour, ["caffeine"]),
    meal(4 * day - 3 * hour, ["caffeine"]),
    // 같은 두 배변에 연결됐지만 훨씬 자주 먹은 유제품
    meal(-2 * day - 3 * hour, ["dairy"]),
    meal(-1 * day - 3 * hour, ["dairy"]),
    meal(-3 * hour, ["dairy"]),
    meal(3 * day - 3 * hour, ["dairy"]),
    meal(4 * day - 3 * hour, ["dairy"]),
  ];
  const result = calcFoodCorrelations(entries, foods);
  assert.deepEqual(result, reference(entries, foods));
  assert.deepEqual(result.map(({food}) => food), ["caffeine", "dairy"]);
  const [caffeine, dairy] = result;
  assert.equal(caffeine.count, dairy.count);
  assert.equal(caffeine.adverseCount, dairy.adverseCount);
  assert.equal(caffeine.exposureCount, 2);
  assert.equal(dairy.exposureCount, 5);
  assert.ok(caffeine.riskScore > dairy.riskScore);
});

test("treats pain, loose and hard stools as adverse reactions but not a normal 4-5 type", () => {
  const entries = [
    entry(0, 2, false, ["bread"]), // 단단한 변
    entry(4 * day, 4, true, ["bread"]), // 통증
    entry(8 * day, 6, false, ["bread"]), // 묽은 변
    entry(12 * day, 5, false, ["bread"]), // 이상 반응 아님
  ];
  const [bread] = calcFoodCorrelations(entries, []);
  assert.equal(bread.count, 4);
  assert.equal(bread.adverseCount, 3);
  assert.equal(bread.adverseRate, 0.75);
  assert.equal(bread.painRate, 0.25);
});

test("keeps the legacy fields and counts direct bowel-entry tags into the bowel linkage", () => {
  const entries = [
    entry(0, 4, false, ["fiber"]),
    entry(4 * day, 4, false, ["fiber"]),
    entry(8 * day, 4, false, ["fiber"]),
    entry(12 * day, 4, false, ["fiber"]),
  ];
  const [fiber] = calcFoodCorrelations(entries, []);
  assert.equal(fiber.food, "fiber");
  assert.equal(fiber.count, 4);
  assert.equal(fiber.avgBristolType, 4);
  assert.equal(fiber.painRate, 0);
  assert.equal(fiber.adverseRate, 0);
  assert.equal(fiber.exposureCount, 0);
  assert.equal(fiber.riskScore, 0);
});
