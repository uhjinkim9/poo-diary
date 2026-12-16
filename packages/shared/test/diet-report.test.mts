import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDietReport,
  DIET_BALANCE_GROUPS,
  FOOD_LEGACY_TAG_MENU,
} from "../src/report/diet-report.ts";

type FoodTag = Parameters<typeof buildDietReport>[0]["foods"][number]["tags"][number];

let sequence = 0;

function food(recordedAt: string, menu: string, tags: FoodTag[] = []) {
  sequence += 1;
  return {
    id: `food-${sequence}`,
    mealGroupId: null,
    menu,
    tags,
    recordedAt,
    createdAt: recordedAt,
    updatedAt: recordedAt,
  };
}

function strength(workoutDate: string, sets: Array<{ exercise: string; weightKg: number | null; reps: number }>) {
  return {
    id: `session-${workoutDate}-${Math.random().toString(16).slice(2, 8)}`,
    workoutDate,
    kind: "strength" as const,
    bodyParts: [],
    strengthSets: sets.map((set, index) => ({
      exercise: set.exercise,
      setNumber: index + 1,
      weightKg: set.weightKg,
      reps: set.reps,
    })),
    climbingResults: [],
    createdAt: `${workoutDate}T10:00:00.000Z`,
    updatedAt: `${workoutDate}T10:00:00.000Z`,
  };
}

test("같은 시각에 기록한 여러 메뉴는 한 끼로 묶인다", () => {
  const report = buildDietReport({
    foods: [
      food("2026-12-16T14:00:00.000Z", "라면", ["noodles", "processed"]), // 23:00 KST
      food("2026-12-16T14:00:00.000Z", "김밥", ["rice"]),
    ],
    workouts: [],
  });

  assert.equal(report.totalMeals, 1);
  assert.deepEqual(report.lateNight.recent[0].menus.sort(), ["김밥", "라면"].sort());
  assert.equal(report.lateNight.count, 1);
});

test("야식은 한국 시간 22시부터 새벽 4시 전까지로 센다", () => {
  const report = buildDietReport({
    foods: [
      food("2026-12-16T12:59:00.000Z", "저녁", ["rice"]), // 21:59 KST
      food("2026-12-16T13:00:00.000Z", "야식1", ["processed"]), // 22:00 KST
      food("2026-12-16T16:30:00.000Z", "야식2", ["noodles"]), // 다음 날 01:30 KST
      food("2026-12-15T19:00:00.000Z", "새벽4시", ["rice"]), // 04:00 KST
      food("2026-12-16T06:00:00.000Z", "점심", ["vegetables"]), // 15:00 KST
    ],
    workouts: [],
  });

  assert.equal(report.totalMeals, 5);
  assert.equal(report.lateNight.count, 2);
  assert.equal(report.lateNight.rate, 0.4);
  assert.equal(report.lateNight.dayCount, 2);
  assert.deepEqual(
    report.lateNight.recent.map((meal) => meal.menus[0]),
    ["야식2", "야식1"],
  );
});

test("최근 야식 목록은 개수 제한을 지킨다", () => {
  const foods = [22, 23].map((hour, index) =>
    food(`2026-12-1${index + 1}T${String(hour - 9).padStart(2, "0")}:00:00.000Z`, `야식${index + 1}`, ["processed"]),
  );
  const report = buildDietReport({ foods, workouts: [] }, { recentLateNightLimit: 1 });

  assert.equal(report.lateNight.count, 2);
  assert.equal(report.lateNight.recent.length, 1);
});

test("기존 식단 태그 전용 행은 끼니로 세지 않고 따로 집계한다", () => {
  const legacyOnly = food("2026-12-16T03:00:00.000Z", FOOD_LEGACY_TAG_MENU, ["meat", "vegetables"]);
  const meal = food("2026-12-16T06:00:00.000Z", "비빔밥", ["rice", "vegetables"]);
  const report = buildDietReport({ foods: [legacyOnly, meal], workouts: [] });

  assert.equal(report.totalMeals, 1);
  assert.equal(report.tagOnlyRecords, 1);
  assert.equal(report.lateNight.count, 0);
  // 배변 기록에서 옮겨온 태그는 식사 비율에 섞이지 않는다.
  const protein = report.balance.find((item) => item.key === "protein");
  assert.equal(protein?.mealCount, 0);
});

test("같은 시각의 태그 전용 행 태그는 그 끼니 태그로 합쳐진다", () => {
  const report = buildDietReport({
    foods: [
      food("2026-12-16T06:00:00.000Z", "비빔밥", ["rice"]),
      food("2026-12-16T06:00:00.000Z", FOOD_LEGACY_TAG_MENU, ["vegetables"]),
    ],
    workouts: [],
  });

  assert.equal(report.totalMeals, 1);
  assert.equal(report.tagOnlyRecords, 0);
  assert.deepEqual(report.lateNight.recent, []);
  assert.equal(report.balance.find((item) => item.key === "vegetable")?.mealCount, 1);
});

test("식단 밸런스는 한 끼에 같은 묶음 태그가 여러 개 있어도 한 번만 센다", () => {
  const report = buildDietReport({
    foods: [
      food("2026-12-16T06:00:00.000Z", "샐러드", ["vegetables", "fiber", "fruits"]),
      food("2026-12-16T09:00:00.000Z", "라면", ["noodles", "processed"]),
      food("2026-12-16T11:00:00.000Z", "치킨", ["meat", "fried"]),
    ],
    workouts: [],
  });

  const vegetable = report.balance.find((item) => item.key === "vegetable");
  assert.equal(vegetable?.mealCount, 1);
  assert.equal(vegetable?.rate, 0.333);
  assert.equal(vegetable?.tagCounts.length, 3);

  const processed = report.balance.find((item) => item.key === "processed");
  assert.equal(processed?.mealCount, 2);
  assert.deepEqual(
    processed?.tagCounts.map((item) => item.tag),
    ["fried", "processed"],
  );

  assert.equal(report.balance.length, DIET_BALANCE_GROUPS.length);
  assert.equal(report.taggedMeals, 3);
});

test("근력 볼륨은 무게×횟수로 계산하고 맨몸 세트는 볼륨에서 뺀다", () => {
  const report = buildDietReport({
    foods: [],
    workouts: [
      strength("2026-12-15", [
        { exercise: "스쿼트", weightKg: 40, reps: 10 },
        { exercise: "스쿼트", weightKg: 50, reps: 5 },
        { exercise: "풀업", weightKg: null, reps: 8 },
      ]),
      strength("2026-12-16", [{ exercise: "벤치 프레스", weightKg: 30, reps: 8 }]),
    ],
  });

  assert.equal(report.workout.workoutDays, 2);
  assert.equal(report.workout.sessions, 2);
  assert.equal(report.workout.setCount, 4);
  assert.equal(report.workout.repCount, 31);
  // 40*10 + 50*5 + 30*8 = 400 + 250 + 240
  assert.equal(report.workout.volumeKg, 890);
  assert.equal(report.workout.topExercises[0].exercise, "스쿼트");
  assert.equal(report.workout.topExercises[0].volumeKg, 650);
  // 같은 주(월요일 시작)로 묶인다.
  assert.deepEqual(report.workout.weekly, [
    { weekStart: "2026-12-14", volumeKg: 890, workoutDays: 2, setCount: 4 },
  ]);
});

test("주간 볼륨은 월요일 기준으로 나뉜다", () => {
  const report = buildDietReport({
    foods: [],
    workouts: [
      strength("2026-12-13", [{ exercise: "스쿼트", weightKg: 40, reps: 10 }]), // 일요일 → 12-07 주
      strength("2026-12-14", [{ exercise: "스쿼트", weightKg: 40, reps: 5 }]), // 월요일 → 12-14 주
    ],
  });

  assert.deepEqual(report.workout.weekly, [
    { weekStart: "2026-12-07", volumeKg: 400, workoutDays: 1, setCount: 1 },
    { weekStart: "2026-12-14", volumeKg: 200, workoutDays: 1, setCount: 1 },
  ]);
});

test("야식이 잦고 채소가 적으면 경고를 낸다", () => {
  const foods = [
    food("2026-12-14T14:00:00.000Z", "라면", ["noodles", "processed"]),
    food("2026-12-15T14:00:00.000Z", "치킨", ["meat", "fried"]),
    food("2026-12-16T14:30:00.000Z", "떡볶이", ["rice", "processed"]),
  ];
  const report = buildDietReport({ foods, workouts: [] });
  const titles = report.warnings.map((warning) => warning.title);

  assert.equal(report.lateNight.count, 3);
  assert.ok(titles.includes("야식이 잦아요"));
  assert.ok(titles.includes("채소·식이섬유가 부족해요"));
  assert.ok(titles.includes("운동 기록이 없어요"));
});

test("기록이 없으면 0으로 안전하게 돌려준다", () => {
  const report = buildDietReport({ foods: [], workouts: [] });

  assert.equal(report.totalMeals, 0);
  assert.equal(report.lateNight.rate, 0);
  assert.deepEqual(report.lateNight.recent, []);
  assert.ok(report.balance.every((item) => item.rate === 0));
  assert.equal(report.workout.volumeKg, 0);
});
