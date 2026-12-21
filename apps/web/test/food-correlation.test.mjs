import assert from "node:assert/strict";
import test from "node:test";
import {calcFoodCorrelations, FOOD_EFFECT_WINDOW} from "../dist-test/foodCorrelation.js";

const hour = 3_600_000;
const base = Date.parse("2026-12-21T12:00:00+09:00");
const at = (offset) => new Date(base + offset).toISOString();

function reference(entries, foods) {
  const totals = new Map();
  for (const entry of entries) {
    const tags = new Set(entry.foods ?? []);
    for (const meal of foods) {
      const elapsed = (Date.parse(entry.recordedAt) - Date.parse(meal.recordedAt)) / hour;
      if (elapsed >= FOOD_EFFECT_WINDOW.minHours && elapsed <= FOOD_EFFECT_WINDOW.maxHours) {
        for (const tag of meal.tags) tags.add(tag);
      }
    }
    for (const food of tags) {
      const value = totals.get(food) ?? {sum: 0, pain: 0, count: 0};
      value.sum += entry.bristolType;
      value.pain += entry.hasPain ? 1 : 0;
      value.count++;
      totals.set(food, value);
    }
  }
  return [...totals].map(([food, {sum, pain, count}]) => ({
    food,
    count,
    avgBristolType: Math.round((sum / count) * 10) / 10,
    painRate: Math.round((pain / count) * 100) / 100,
  })).sort((a, b) => b.count - a.count);
}

test("preserves inclusive boundaries, ignores invalid timestamps and keeps stable tie order", () => {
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
  assert.deepEqual(result.map(({food}) => food), ["water", "spicy", "meat", "fiber", "coffee"]);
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
