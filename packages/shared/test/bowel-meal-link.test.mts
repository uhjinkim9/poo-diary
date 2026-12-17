import assert from "node:assert/strict";
import test from "node:test";
import {
  BOWEL_MEAL_WINDOW,
  buildBowelMealLinks,
  formatElapsedHours,
} from "../src/report/bowel-meal-link.ts";

type FoodTag = Parameters<typeof buildBowelMealLinks>[1][number]["tags"][number];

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

/** 2026-12-17 09:15 KST 배변처럼, 한국 시간을 그대로 읽을 수 있게 만든 배변 기록. */
function bowel(recordedAt: string, bristolType = 5, hasPain = false, memo?: string) {
  sequence += 1;
  return {
    id: `bowel-${sequence}`,
    bristolType: bristolType as 1 | 2 | 3 | 4 | 5 | 6 | 7,
    color: "brown" as const,
    hasPain,
    foods: [] as FoodTag[],
    hadEnoughSleep: true,
    overate: false,
    hadUrgency: false,
    wasHardToHold: false,
    hadToStrain: false,
    feltIncomplete: false,
    feltRelieved: true,
    spentLongInToilet: false,
    memo,
    recordedAt,
    createdAt: recordedAt,
    updatedAt: recordedAt,
  };
}

test("연결 창은 기존 식단 영향 분석과 같은 2시간 전 ~ 72시간 전이다", () => {
  assert.deepEqual(BOWEL_MEAL_WINDOW, { minHours: 2, maxHours: 72 });
});

test("배변 2시간 전부터 72시간 전까지 먹은 식단만 연결한다", () => {
  const links = buildBowelMealLinks(
    [bowel("2026-12-17T00:15:00.000Z")], // 12/17 09:15 KST
    [
      food("2026-12-16T23:15:00.000Z", "방금 먹은 토스트"), // 1시간 전 → 제외
      food("2026-12-16T22:15:00.000Z", "두 시간 전 김밥"), // 2시간 전 → 포함
      food("2026-12-14T00:15:00.000Z", "사흘 전 파스타"), // 72시간 전 → 포함
      food("2026-12-13T23:55:00.000Z", "사흘 전 야식"), // 72시간 20분 전 → 제외
    ],
  );

  assert.equal(links.length, 1);
  assert.deepEqual(
    links[0].meals.map((meal) => meal.menus[0]),
    ["두 시간 전 김밥", "사흘 전 파스타"],
  );
});

test("같은 시각에 기록한 메뉴는 한 끼로 묶고, 메뉴 없는 태그 행은 끼로 세지 않는다", () => {
  const links = buildBowelMealLinks(
    [bowel("2026-12-17T00:15:00.000Z")],
    [
      food("2026-12-16T10:15:00.000Z", "새우파스타", ["noodles", "fish"]),
      food("2026-12-16T10:15:00.000Z", "샐러드", ["vegetables"]),
      food("2026-12-17T00:15:00.000Z", "기존 식단 태그", ["spicy"]),
    ],
  );

  assert.equal(links[0].meals.length, 1);
  assert.deepEqual(links[0].meals[0].menus.sort(), ["샐러드", "새우파스타"].sort());
  assert.deepEqual(links[0].meals[0].tags.sort(), ["fish", "noodles", "vegetables"].sort());
  assert.equal(links[0].meals[0].elapsedHours, 14);
  assert.equal(links[0].meals[0].elapsedLabel, "14시간 전");
});

test("식단은 배변과 가까운 순으로 정렬하고, 하루 전 식단은 날짜가 다르다고 표시한다", () => {
  const links = buildBowelMealLinks(
    [bowel("2026-12-17T00:15:00.000Z")],
    [
      food("2026-12-14T12:15:00.000Z", "사흘 전 점심"), // 60시간 전
      food("2026-12-16T10:15:00.000Z", "어제 저녁"), // 14시간 전
      food("2026-12-15T22:15:00.000Z", "그제 늦은 밤"), // 26시간 전
    ],
  );

  assert.deepEqual(
    links[0].meals.map((meal) => meal.menus[0]),
    ["어제 저녁", "그제 늦은 밤", "사흘 전 점심"],
  );
  assert.deepEqual(
    links[0].meals.map((meal) => meal.elapsedLabel),
    ["14시간 전", "1일 2시간 전", "2일 12시간 전"],
  );
  assert.equal(links[0].meals[0].isPreviousDay, true);
  assert.equal(links[0].meals[0].dateKey, "2026-12-16");
});

test("그날 배변 기록이 없으면 빈 배열을 돌려준다", () => {
  const links = buildBowelMealLinks(
    [],
    [food("2026-12-16T10:15:00.000Z", "새우파스타", ["noodles"])],
  );
  assert.deepEqual(links, []);
});

test("연결된 식단이 없으면 배변 기록은 남기고 meals는 비운다", () => {
  const links = buildBowelMealLinks(
    [bowel("2026-12-17T00:15:00.000Z", 5, true, "조금 힘들었음")],
    [food("2026-12-16T23:50:00.000Z", "배변 25분 전 간식")],
  );

  assert.equal(links.length, 1);
  assert.deepEqual(links[0].meals, []);
  assert.deepEqual(links[0].tags, []);
  assert.equal(links[0].bristolType, 5);
  assert.equal(links[0].hasPain, true);
  assert.equal(links[0].memo, "조금 힘들었음");
});

test("그날 배변 기록이 여러 개면 시각 순으로, 각 배변마다 다른 식단을 연결한다", () => {
  const links = buildBowelMealLinks(
    [
      bowel("2026-12-17T11:00:00.000Z"), // 20:00 KST
      bowel("2026-12-17T00:15:00.000Z"), // 09:15 KST
    ],
    [
      food("2026-12-16T10:00:00.000Z", "전날 저녁", ["rice"]),
      food("2026-12-17T05:00:00.000Z", "점심", ["noodles"]), // 14:00 KST
    ],
  );

  assert.deepEqual(
    links.map((link) => link.recordedAt),
    ["2026-12-17T00:15:00.000Z", "2026-12-17T11:00:00.000Z"],
  );
  assert.deepEqual(
    links[0].meals.map((meal) => meal.menus[0]),
    ["전날 저녁"],
  );
  // 20:00 배변은 09:15 배변 이후에 먹은 점심만 본다(전날 저녁은 앞선 배변 쪽 기록).
  assert.deepEqual(
    links[1].meals.map((meal) => meal.menus[0]),
    ["점심"],
  );
});

test("연결 창을 옵션으로 바꿀 수 있다", () => {
  const links = buildBowelMealLinks(
    [bowel("2026-12-17T00:15:00.000Z")],
    [food("2026-12-16T18:15:00.000Z", "여섯 시간 전", ["rice"])], // 6시간 전
    { minHours: 6, maxHours: 12 },
  );

  assert.deepEqual(
    links[0].meals.map((meal) => meal.elapsedHours),
    [6],
  );
});

test("직전 배변이 있으면 그 이후에 먹은 식단만 연결한다", () => {
  const links = buildBowelMealLinks(
    [bowel("2026-12-17T00:15:00.000Z")], // 12/17 09:15 KST
    [
      food("2026-12-16T14:00:00.000Z", "직전 배변 전 저녁"), // 12/16 23:00 KST → 직전 배변 이전
      food("2026-12-16T21:00:00.000Z", "직전 배변 후 아침"), // 12/17 06:00 KST
    ],
    {
      history: [
        bowel("2026-12-16T20:00:00.000Z"), // 12/17 05:00 KST, 직전 배변
        bowel("2026-12-17T00:15:00.000Z"),
      ],
    },
  );

  assert.equal(links.length, 1);
  assert.deepEqual(
    links[0].meals.map((meal) => meal.menus[0]),
    ["직전 배변 후 아침"],
  );
  assert.equal(links[0].previousPooRecordedAt, "2026-12-16T20:00:00.000Z");
});

test("직전 배변과 같은 시각에 기록한 식단도 다음 배변에 다시 연결하지 않는다", () => {
  const links = buildBowelMealLinks(
    [bowel("2026-12-17T00:15:00.000Z")],
    [food("2026-12-16T20:00:00.000Z", "직전 배변과 같은 시각의 식단")], // 7시간 15분 전
    {
      history: [
        bowel("2026-12-16T20:00:00.000Z"),
        bowel("2026-12-17T00:15:00.000Z"),
      ],
    },
  );

  assert.deepEqual(links[0].meals, []);
});

test("하루치 목록만 넘기면 그날 첫 배변의 직전 배변을 놓치고, 전체 기록을 넘기면 건너뛴다", () => {
  const day = [bowel("2026-12-17T00:15:00.000Z")]; // 12/17 09:15 KST
  const history = [
    bowel("2026-12-16T20:00:00.000Z"), // 12/17 05:00 KST
    bowel("2026-12-17T00:15:00.000Z"),
  ];
  const foods = [food("2026-12-16T17:00:00.000Z", "새벽 야식")]; // 12/17 02:00 KST

  const withoutHistory = buildBowelMealLinks(day, foods);
  const withHistory = buildBowelMealLinks(day, foods, { history });

  assert.deepEqual(
    withoutHistory[0].meals.map((meal) => meal.menus[0]),
    ["새벽 야식"],
  );
  assert.deepEqual(withHistory[0].meals, []);
  assert.equal(withHistory[0].previousPooRecordedAt, "2026-12-16T20:00:00.000Z");
});

test("'배변 없음'으로 기록된 날은 직전 배변으로 치지 않는다", () => {
  const links = buildBowelMealLinks(
    [bowel("2026-12-17T00:15:00.000Z")], // 12/17 09:15 KST
    [food("2026-12-15T12:00:00.000Z", "그저께 저녁")], // 12/15 21:00 KST, 36시간 15분 전
    {
      history: [
        bowel("2026-12-15T03:00:00.000Z"), // 12/15 12:00 KST, 실제 배변
        bowel("2026-12-16T00:00:00.000Z"), // 12/16 09:00 KST, '배변 없음'으로 기록된 날에 남은 기록
        bowel("2026-12-17T00:15:00.000Z"),
      ],
      noBowelMovementDates: ["2026-12-16"],
    },
  );

  assert.deepEqual(
    links[0].meals.map((meal) => meal.menus[0]),
    ["그저께 저녁"],
  );
  assert.equal(links[0].previousPooRecordedAt, "2026-12-15T03:00:00.000Z");
});

test("3일 넘게 배변이 없었으면 최대 72시간 전까지 연결한다", () => {
  const links = buildBowelMealLinks(
    [bowel("2026-12-17T00:15:00.000Z")],
    [
      food("2026-12-14T00:15:00.000Z", "정확히 72시간 전"), // 경계 포함
      food("2026-12-14T00:14:00.000Z", "72시간 1분 전"), // 경계 밖
    ],
    {
      history: [
        bowel("2026-12-10T00:00:00.000Z"), // 7일 전, 72시간 상한보다 앞선 배변
        bowel("2026-12-17T00:15:00.000Z"),
      ],
    },
  );

  assert.deepEqual(
    links[0].meals.map((meal) => meal.menus[0]),
    ["정확히 72시간 전"],
  );
  assert.equal(links[0].previousPooRecordedAt, "2026-12-10T00:00:00.000Z");
});

test("직전 배변이 2시간 안쪽이면 그 사이 식단은 앞선 배변 쪽으로만 본다", () => {
  const links = buildBowelMealLinks(
    [
      bowel("2026-12-17T00:15:00.000Z"), // 09:15 KST
      bowel("2026-12-17T03:15:00.000Z"), // 12:15 KST
    ],
    [food("2026-12-17T00:45:00.000Z", "두 배변 사이 간식")], // 09:45 KST
  );

  assert.deepEqual(links[0].meals, []);
  assert.deepEqual(
    links[1].meals.map((meal) => meal.menus[0]),
    ["두 배변 사이 간식"],
  );
});

test("경과 시간 문구는 시간·일 단위로 읽기 쉽게 만든다", () => {
  assert.equal(formatElapsedHours(2), "2시간 전");
  assert.equal(formatElapsedHours(2.5), "2.5시간 전");
  assert.equal(formatElapsedHours(23.9), "23.9시간 전");
  assert.equal(formatElapsedHours(24), "1일 전");
  assert.equal(formatElapsedHours(26), "1일 2시간 전");
  assert.equal(formatElapsedHours(72), "3일 전");
});
