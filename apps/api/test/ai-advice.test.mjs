import assert from "node:assert/strict";
import {createRequire} from "node:module";
import test from "node:test";
import {AiAdviceService} from "../dist-test/advice/advice/ai-advice.service.js";
import {parseAdvice} from "../dist-test/advice/advice/advice-model.js";
import {SYSTEM_PROMPT} from "../dist-test/advice/advice/advice-prompts.js";

const require = createRequire(import.meta.url);
const timers = require("node:timers/promises");
const advice = {
  summary: "기록한 식사를 참고하세요.",
  nutritionAndMeals: {
    macroDirection: "단백질을 곁들이세요.",
    energyDirection: "활동에 맞춰 조절하세요.",
    portionGuide: "평소 양에서 시작하세요.",
    menuExamples: ["두부덮밥", "달걀국"],
  },
  workoutAndRest: {
    weeklyFrequency: "주 2회 예시",
    todayIntensity: "가볍게 걷기",
    restTiming: "필요할 때 쉬기",
  },
  gutAndCycleNote: {
    gutNote: "오늘 기록을 살펴보세요.",
    cycleNote: "참고용 추정",
  },
};

const success = () =>
  new Response(
    JSON.stringify({
      candidates: [
        {
          finishReason: "STOP",
          content: {parts: [{text: JSON.stringify(advice)}]},
        },
      ],
    }),
  );

function createService(source = {}, fallbackModel) {
  const env = {
    GEMINI_API_KEY: "test-key",
    GEMINI_MODEL: "test-primary",
    GEMINI_FALLBACK_MODEL: fallbackModel,
  };
  return new AiAdviceService({get: (key) => env[key]}, source);
}

test("429 uses capped Retry-After, retries the primary model once, then tries fallback", async (t) => {
  const service = createService({}, "test-fallback");
  const waits = t.mock.method(timers, "setTimeout", async () => {});
  const replies = [
    new Response(null, {status: 429, headers: {"Retry-After": "12"}}),
    new Response(null, {status: 503}),
    success(),
  ];
  const requests = t.mock.method(globalThis, "fetch", async () =>
    replies.shift(),
  );
  const result = await service.requestAdvice({});
  assert.equal(result.model, "test-fallback");
  assert.deepEqual(
    waits.mock.calls.map(({arguments: args}) => args[0]),
    [3000],
  );
  assert.deepEqual(
    requests.mock.calls.map(({arguments: args}) => new URL(args[0]).pathname),
    [
      "/v1beta/models/test-primary:generateContent",
      "/v1beta/models/test-primary:generateContent",
      "/v1beta/models/test-fallback:generateContent",
    ],
  );
  const {generationConfig} = JSON.parse(
    requests.mock.calls[0].arguments[1].body,
  );
  assert.equal(generationConfig.temperature, 0.5);
  assert.equal(generationConfig.maxOutputTokens, 1024);
});

test("503 without a header retries once without a fallback", async (t) => {
  const waits = t.mock.method(timers, "setTimeout", async () => {});
  const requests = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, {status: 503}),
  );
  await assert.rejects(createService().requestAdvice({}), {status: 502});
  assert.equal(requests.mock.callCount(), 2);
  assert.equal(waits.mock.calls[0].arguments[0], 1500);
});

test("404 immediately tries the configured fallback; 403 does not", async (t) => {
  const replies = [
    new Response(null, {status: 404}),
    success(),
    new Response(null, {status: 403}),
  ];
  const requests = t.mock.method(globalThis, "fetch", async () =>
    replies.shift(),
  );
  const waits = t.mock.method(timers, "setTimeout", async () => {});
  const service = createService({}, "test-fallback");
  assert.equal((await service.requestAdvice({})).model, "test-fallback");
  await assert.rejects(service.requestAdvice({}), {status: 502});
  assert.equal(requests.mock.callCount(), 3);
  assert.equal(waits.mock.callCount(), 0);
});

test("long fields truncate at a sentence or word while invalid fields are rejected", () => {
  const sentence = "식단 기록을 살펴보세요. ".repeat(12).trimEnd();
  const parsed = parseAdvice(
    JSON.stringify({
      ...advice,
      summary: sentence + " " + "추가 설명 ".repeat(35),
      nutritionAndMeals: {
        ...advice.nutritionAndMeals,
        menuExamples: ["두부 덮밥 ".repeat(30), "🍲".repeat(70)],
      },
    }),
    false,
  );
  assert.equal(parsed.summary, sentence);
  assert.match(parsed.nutritionAndMeals.menuExamples[0], /(?:두부|덮밥)…$/u);
  assert.equal(parsed.nutritionAndMeals.menuExamples[1], "🍲".repeat(59) + "…");
  for (const summary of ["  ", 12]) {
    assert.throws(
      () => parseAdvice(JSON.stringify({...advice, summary}), false),
      /Invalid advice text/,
    );
  }
});

test("same-account requests share Gemini work outside the write transaction and respect the latest cycle preference", async (t) => {
  let saved;
  let transactionOpen = false;
  const builder = {
    insert: () => builder,
    values: (row) => {
      saved = {...row, createdAt: new Date(), id: "one"};
      return builder;
    },
    orIgnore: () => builder,
    execute: async () => {},
  };
  const repo = {
    findOneBy: async () => saved,
    findOneByOrFail: async () => saved,
    createQueryBuilder: () => builder,
  };
  const manager = {
    findOne: async () => ({
      goalMode: "maintain",
      cycleEnabled: !transactionOpen,
    }),
    getRepository: () => repo,
    query: async (sql) => {
      assert.equal(transactionOpen, false);
      if (sql.includes('FROM "diary_entry"')) return [{recorded: 1}];
      if (sql.includes('FROM "daily_bowel_status"')) return [{days: 0}];
      if (sql.includes('FROM "inbody_record"')) {
        assert.match(sql, /ORDER BY "measuredAt" DESC LIMIT 3/);
        return [
          {measuredDate: "2020-03-01", weightKg: 68, skeletalMuscleKg: 29, bodyFatKg: 16, bodyFatPercent: 23.5},
          {measuredDate: "2020-02-01", weightKg: 69, skeletalMuscleKg: 28, bodyFatKg: 17, bodyFatPercent: 24.6},
          {measuredDate: "2020-01-01", weightKg: 70, skeletalMuscleKg: 28, bodyFatKg: null, bodyFatPercent: null},
        ];
      }
      if (sql.includes('FROM "menstrual_cycle"'))
        return [{startedAt: "2020-01-01", endedAt: null}];
      if (sql.includes('FROM "food_entry"')) {
        return [
          "  두부   덮밥 ",
          "두부 덮밥",
          ...Array.from({length: 10}, (_, i) => `메뉴${i} ${"글".repeat(45)}`),
        ].map((recentMenu, i) => ({mealKey: String(i), tags: [], recentMenu}));
      }
      return [];
    },
  };
  const source = {
    manager,
    getRepository: () => repo,
    transaction: async (work) => {
      transactionOpen = true;
      try {
        return await work(manager);
      } finally {
        transactionOpen = false;
      }
    },
  };
  const requests = t.mock.method(globalThis, "fetch", async (_, options) => {
    assert.equal(transactionOpen, false);
    const request = JSON.parse(options.body);
    assert.equal(request.systemInstruction.parts[0].text, SYSTEM_PROMPT);
    assert.match(SYSTEM_PROMPT, /모든 문자열에는 입력 JSON의 영문 키명, 변수명, 내부 식별자, 영문 상태 코드를 그대로 쓰지 않는다/);
    assert.match(SYSTEM_PROMPT, /daysSinceLastWorkout.*0이면 ‘오늘 운동 기록이 있으므로’/);
    assert.match(SYSTEM_PROMPT, /gut\.recorded.*배변 기록의 총 건수.*배변 기록 11건.*‘11일간’/);
    const context = JSON.parse(request.contents[0].parts[0].text);
    assert.equal(context.meals.recentMenus[0], "두부 덮밥");
    assert.equal(context.meals.recentMenus.length, 8);
    assert.ok(context.meals.recentMenus.every((menu) => menu.length <= 40));
    assert.ok(context.cycle);
    assert.deepEqual(
      context.inBodyMeasurements.map(({measuredDate, weightKg}) => [measuredDate, weightKg]),
      [["2020-03-01", 68], ["2020-02-01", 69], ["2020-01-01", 70]],
    );
    assert.equal(context.inBodyMeasurements[2].bodyFatKg, null);
    assert.equal(context.inBodyChange.weightKg, -1);
    return success();
  });
  const service = createService(source);
  const [first, second] = await Promise.all([
    service.generateToday("user"),
    service.generateToday("user"),
  ]);
  assert.equal(requests.mock.callCount(), 1);
  assert.deepEqual(first, second);
  assert.equal(first.advice.gutAndCycleNote.cycleNote, null);
  assert.equal(saved.gutAndCycleNote.cycleNote, null);
  assert.equal(saved.recordBasis.inBodyDate, "2020-03-01");
});

test("today marks advice stale when new records exist after it was created", async () => {
  const createdAt = new Date("2026-12-29T00:00:00.000Z");
  const row = {
    id: "one",
    userId: "user",
    adviceDate: "2026-12-29",
    createdAt,
    recordBasis: null,
    summary: "요약",
    nutritionAndMeals: advice.nutritionAndMeals,
    workoutAndRest: advice.workoutAndRest,
    gutAndCycleNote: advice.gutAndCycleNote,
  };
  let queryArgs;
  const source = {
    getRepository: () => ({
      findOneBy: async () => row,
      findOne: async () => ({cycleEnabled: true}),
    }),
    manager: {
      query: async (sql, params) => {
        queryArgs = {sql, params};
        return [{hasNew: true}];
      },
    },
  };
  const result = await createService(source).today("user");
  assert.equal(result.advice.stale, true);
  assert.deepEqual(queryArgs.params, ["user", createdAt]);
  assert.match(queryArgs.sql, /FROM "diary_entry"[\s\S]*"updatedAt" > \$2/);
  assert.match(queryArgs.sql, /FROM "food_entry"[\s\S]*"updatedAt" > \$2/);
  assert.match(queryArgs.sql, /FROM "workout_session"[\s\S]*"updatedAt" > \$2/);
});

test("refresh regenerates today's advice and overwrites the existing row", async (t) => {
  let saved = {
    id: "one",
    userId: "user",
    adviceDate: "2026-12-29",
    createdAt: new Date("2020-01-01T00:00:00.000Z"),
    recordBasis: null,
    summary: "old",
    nutritionAndMeals: advice.nutritionAndMeals,
    workoutAndRest: advice.workoutAndRest,
    gutAndCycleNote: advice.gutAndCycleNote,
  };
  let updateCalls = 0;
  let insertCalls = 0;
  const repo = {
    findOneBy: async () => saved,
    findOneByOrFail: async () => saved,
    update: async (_criteria, values) => {
      updateCalls += 1;
      saved = {...saved, ...values};
      return {affected: 1};
    },
    createQueryBuilder: () => ({
      insert: () => ({
        values: () => ({
          orIgnore: () => ({
            execute: async () => {
              insertCalls += 1;
            },
          }),
        }),
      }),
    }),
  };
  const manager = {
    findOne: async () => ({goalMode: "maintain", cycleEnabled: false}),
    getRepository: () => repo,
    query: async (sql) => {
      if (sql.includes('FROM "diary_entry"'))
        return [{recorded: 0, hard: 0, loose: 0, pain: 0, bloatingMentions: 0, discomfortMentions: 0}];
      if (sql.includes('FROM "daily_bowel_status"')) return [{days: 0}];
      return [];
    },
  };
  const source = {
    manager,
    getRepository: () => repo,
    transaction: async (work) => work(manager),
  };
  t.mock.method(globalThis, "fetch", async () => success());
  const result = await createService(source).generateToday("user", {
    refresh: true,
  });
  assert.equal(updateCalls, 1);
  assert.equal(insertCalls, 0);
  assert.equal(result.advice.summary, advice.summary);
  assert.equal(result.advice.stale, false);
});
