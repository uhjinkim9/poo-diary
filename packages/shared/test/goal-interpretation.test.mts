import assert from "node:assert/strict";
import test from "node:test";
import { compositionGoalComment, foodGoalComment, isPositiveCompositionChange } from "../src/report/goal-interpretation.ts";

test("loss highlights lower fat and stable or increasing skeletal muscle", () => {
  assert.equal(isPositiveCompositionChange("loss", "bodyFatKg", -1), true);
  assert.equal(isPositiveCompositionChange("loss", "bodyFatPercent", -0.3), true);
  assert.equal(isPositiveCompositionChange("loss", "skeletalMuscleKg", 0), true);
  assert.equal(isPositiveCompositionChange("loss", "skeletalMuscleKg", -0.1), false);
  assert.equal(isPositiveCompositionChange("loss", "weightKg", -1), false);
});

test("gain highlights weight and skeletal muscle increases", () => {
  assert.equal(isPositiveCompositionChange("gain", "weightKg", 1), true);
  assert.equal(isPositiveCompositionChange("gain", "skeletalMuscleKg", 0.1), true);
  assert.equal(isPositiveCompositionChange("gain", "skeletalMuscleKg", 0), false);
  assert.equal(isPositiveCompositionChange("gain", "bodyFatKg", 1), false);
  assert.match(foodGoalComment("gain"), /충분히.*단백질/);
});

test("maintenance and missing comparisons remain neutral", () => {
  const changes = { weightKg: 1, skeletalMuscleKg: 0, bodyFatKg: -1, bodyFatPercent: null };
  assert.equal(isPositiveCompositionChange("maintain", "bodyFatKg", -1), false);
  assert.equal(isPositiveCompositionChange("gain", "weightKg", null), false);
  assert.match(compositionGoalComment("maintain", changes), /변동 폭/);
  assert.match(compositionGoalComment("loss", changes), /골격근량은 유지/);
  assert.match(compositionGoalComment("gain", {
    weightKg: null, skeletalMuscleKg: null, bodyFatKg: null, bodyFatPercent: null,
  }), /비교할 측정값/);
});
