import assert from "node:assert/strict";
import test from "node:test";
import {
  bowelPhase,
  calculateFertilityPredictions,
  getCycleOutlook,
  summarizeCycles,
} from "../dist-test/cyclePrediction.js";

const cycle = (startedAt, endedAt = null) => ({
  startedAt,
  endedAt,
  createdAt: "",
  updatedAt: "",
});

// 최근 시작일 2026-12-07, 평균 주기 27일 (2026-11-10 → 2026-12-07)
const cycles27 = [cycle("2026-11-10", "2026-11-14"), cycle("2026-12-07", "2026-12-11")];

test("summary reports the interval count actually used for the average", () => {
  const one = summarizeCycles(cycles27);
  assert.equal(one.average, 27);
  assert.equal(one.intervalCount, 1);

  const starts = [
    "2026-01-01",
    "2026-01-29",
    "2026-02-26",
    "2026-03-26",
    "2026-04-23",
    "2026-05-21",
    "2026-06-18",
    "2026-07-16",
    "2026-08-13",
  ];
  const many = summarizeCycles(starts.map((s) => cycle(s)));
  assert.equal(many.intervalCount, 6);

  const single = summarizeCycles([cycle("2026-12-07")]);
  assert.equal(single.average, null);
  assert.equal(single.intervalCount, 0);
});

test("next period uses the latest record's next prediction even after ovulation passes", () => {
  const predictions = calculateFertilityPredictions(cycles27);
  assert.equal(predictions[0].nextPeriod, "2027-01-03");
  assert.equal(predictions[0].ovulation, "2026-12-20");

  const outlook = getCycleOutlook(cycles27, "2026-12-24");
  assert.equal(outlook.nextPeriod, "2027-01-03");
  assert.equal(outlook.daysUntilNextPeriod, 10);
  assert.equal(outlook.nextPeriodLabel, "10일 전");

  // 가임기·배란일은 이미 지난 이번 주기(12.20)가 아니라 다가오는 다음 가임기를 보여준다.
  assert.equal(outlook.nextFertility.ovulation, "2027-01-16");
  assert.equal(outlook.nextFertility.fertileDates[0], "2027-01-11");
  assert.equal(outlook.nextFertility.fertileDates.at(-1), "2027-01-16");
  assert.equal(outlook.nextFertility.nextPeriod, "2027-01-30");
  assert.equal(outlook.upcomingFertility[1].ovulation, "2027-02-12");
});

test("next period becomes overdue instead of skipping a month", () => {
  const outlook = getCycleOutlook(cycles27, "2027-01-05");
  assert.equal(outlook.nextPeriod, "2027-01-03");
  assert.equal(outlook.daysUntilNextPeriod, -2);
  assert.equal(outlook.nextPeriodLabel, "예정일 지남");
  assert.equal(outlook.nextFertility.ovulation, "2027-01-16");
});

test("next period label handles the due day and upcoming fertile window", () => {
  const due = getCycleOutlook(cycles27, "2027-01-03");
  assert.equal(due.daysUntilNextPeriod, 0);
  assert.equal(due.nextPeriodLabel, "오늘 예정");

  const fertile = getCycleOutlook(cycles27, "2026-12-15");
  assert.equal(fertile.nextPeriodLabel, "19일 전");
  assert.equal(fertile.nextFertility.ovulation, "2026-12-20");
  assert.equal(fertile.nextFertility.fertileDates[0], "2026-12-15");

  const none = getCycleOutlook([cycle("2026-12-07", "2026-12-11")], "2026-12-24");
  assert.equal(none.predictions.length, 0);
  assert.equal(none.nextPeriod, null);
  assert.equal(none.nextPeriodLabel, "기록 중");
  assert.equal(none.nextFertility, null);
});

test("bowel phase follows the average-cycle ovulation window", () => {
  // 평균 27일 → 예상 배란일 13일차, 배란 전후 11~15일차, 월경 전 21일차부터
  const at = (today) => bowelPhase(cycles27, today)?.title ?? null;

  assert.equal(at("2026-12-08"), "월경 중 · 2일차");
  assert.equal(at("2026-12-11"), "월경 중 · 5일차");
  assert.equal(at("2026-12-14"), "월경 후 추정 단계"); // 8일차
  assert.equal(at("2026-12-17"), "배란 전후 추정 단계"); // 11일차 (배란 전후 11~15일차)
  assert.equal(at("2026-12-19"), "배란 전후 추정 단계"); // 13일차
  assert.equal(at("2026-12-21"), "배란 전후 추정 단계"); // 15일차
  assert.equal(at("2026-12-22"), "배란 이후 추정 단계"); // 16일차
  assert.equal(at("2026-12-24"), "배란 이후 추정 단계"); // 18일차
  assert.equal(at("2026-12-27"), "월경 전 추정 단계"); // 21일차
  assert.equal(at("2027-01-10"), null); // 35일차 > 27 + 7
});

test("bowel phase returns null without an average or before the latest record", () => {
  assert.equal(bowelPhase([], "2026-12-24"), null);
  assert.equal(
    bowelPhase([cycle("2026-12-07", "2026-12-11")], "2026-12-24"),
    null,
  );
  assert.equal(
    bowelPhase(cycles27, "2026-12-06"),
    null,
  );
});
