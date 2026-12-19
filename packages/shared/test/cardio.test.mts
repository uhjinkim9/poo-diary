import assert from "node:assert/strict";
import test from "node:test";
import {
  cardioRecordSummary,
  cardioSeconds,
  distanceFromSpeed,
  formatCardioDuration,
  paceFromSpeed,
  paceFromTimeAndDistance,
} from "../src/report/cardio.ts";

test("adds minutes and seconds into total seconds", () => {
  assert.equal(cardioSeconds(5, 30), 330);
  assert.equal(cardioSeconds(null, null), 0);
  assert.equal(cardioSeconds(12, undefined), 720);
});

test("formats duration text", () => {
  assert.equal(formatCardioDuration(300), "5분");
  assert.equal(formatCardioDuration(330), "5분 30초");
  assert.equal(formatCardioDuration(45), "45초");
  assert.equal(formatCardioDuration(0), "");
});

test("computes pace from speed or from time and distance", () => {
  assert.equal(paceFromSpeed(9), "6'40\"");
  assert.equal(paceFromSpeed(0), null);
  assert.equal(paceFromSpeed(null), null);
  assert.equal(paceFromTimeAndDistance(30, 0, 5), "6'00\"");
  assert.equal(paceFromTimeAndDistance(0, 0, 5), null);
  assert.equal(paceFromTimeAndDistance(30, 0, null), null);
});

test("suggests treadmill distance from speed and time", () => {
  assert.equal(distanceFromSpeed(8, 30, 0), 4);
  assert.equal(distanceFromSpeed(9.5, 20, 0), 3.17);
  assert.equal(distanceFromSpeed(8, 0, 0), null);
  assert.equal(distanceFromSpeed(null, 30, 0), null);
});

test("summarizes a stepper record like today's 12 level, 5 min, 1900 steps", () => {
  assert.equal(
    cardioRecordSummary({
      machine: "stepper",
      level: 12,
      durationMinutes: 5,
      durationSeconds: 0,
      steps: 1900,
    }),
    "스텝밀 · 레벨 12 · 5분 · 1,900개",
  );
});

test("summarizes each machine with only the filled fields", () => {
  assert.equal(
    cardioRecordSummary({
      machine: "treadmill",
      speedKmh: 9,
      inclinePercent: 5,
      durationMinutes: 30,
      distanceKm: 4.5,
    }),
    "러닝머신 · 9km/h · 경사 5% · 30분 · 4.5km · 페이스 6'40\"",
  );
  assert.equal(
    cardioRecordSummary({
      machine: "cycle",
      level: 5,
      durationMinutes: 20,
      distanceKm: 8,
      cadenceRpm: 80,
      calories: 210,
    }),
    "사이클 · 레벨 5 · 20분 · 8km · 80rpm · 210kcal",
  );
  assert.equal(
    cardioRecordSummary({ machine: "elliptical", level: 6, durationMinutes: 15 }),
    "일립티컬 · 레벨 6 · 15분",
  );
});
