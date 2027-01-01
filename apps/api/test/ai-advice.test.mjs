import assert from "node:assert/strict";
import {createRequire} from "node:module";
import test from "node:test";
import {AiAdviceService} from "../dist-test/advice/advice/ai-advice.service.js";
import {parseAdvice} from "../dist-test/advice/advice/advice-model.js";
import {SYSTEM_PROMPT} from "../dist-test/advice/advice/advice-prompts.js";
import {
  COMPOSITION_PRIORITY,
  compositionFocus,
} from "../dist-test/advice/advice/advice-composition.js";
import {
  adviceWindow,
  collectAdviceContext,
} from "../dist-test/advice/advice/advice-context.js";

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

const todayLossChange = {
  weightKg: 0.4,
  skeletalMuscleKg: 0.5,
  bodyFatKg: -0.5,
  bodyFatPercentagePoints: -1.2,
};

function contextManager({goalMode = "loss", inbodyRows, heightCm = null, gender = null}) {
  return {
    findOne: async () => ({goalMode, cycleEnabled: false, heightCm, gender}),
    query: async (sql) => {
      if (sql.includes('FROM "diary_entry"')) return [{recorded: 0}];
      if (sql.includes('FROM "daily_bowel_status"')) return [{days: 0}];
      if (sql.includes('FROM "inbody_record"')) {
        assert.match(sql, /"bodyFatPercent", "bmi"/);
        return inbodyRows;
      }
      if (sql.includes('FROM "food_entry"')) return [];
      if (sql.includes('FROM "workout_session"')) return [];
      if (sql.includes('FROM "menstrual_cycle"')) throw new Error("cycle disabled");
      return [];
    },
  };
}

test("loss-mode composition focus ranks body-fat percentage and mass before weight", () => {
  assert.deepEqual(COMPOSITION_PRIORITY.loss, [
    "bodyFatPercent",
    "bodyFatKg",
    "skeletalMuscleKg",
    "weightKg",
  ]);
  assert.deepEqual(COMPOSITION_PRIORITY.gain, [
    "skeletalMuscleKg",
    "weightKg",
    "bodyFatPercent",
    "bodyFatKg",
  ]);
  assert.deepEqual(compositionFocus("loss", todayLossChange), {
    priorityMetrics: [
      "bodyFatPercent",
      "bodyFatKg",
      "skeletalMuscleKg",
      "weightKg",
    ],
    bodyFatMetricsMissing: false,
  });
  // 체지방률이 비어도 체지방량이 있으면 체지방 지표로 판단한다.
  assert.deepEqual(
    compositionFocus("loss", {
      ...todayLossChange,
      bodyFatPercentagePoints: null,
    }),
    {
      priorityMetrics: ["bodyFatKg", "skeletalMuscleKg", "weightKg"],
      bodyFatMetricsMissing: false,
    },
  );
  // 체지방률·체지방량이 모두 비면 체중만으로 감량을 판단하지 않도록 표시한다.
  assert.deepEqual(
    compositionFocus("loss", {
      weightKg: 0.4,
      skeletalMuscleKg: 0.5,
      bodyFatKg: null,
      bodyFatPercentagePoints: null,
    }),
    {
      priorityMetrics: ["skeletalMuscleKg", "weightKg"],
      bodyFatMetricsMissing: true,
    },
  );
  // 증량 모드는 기존처럼 골격근량·체중을 먼저 본다.
  assert.deepEqual(compositionFocus("gain", todayLossChange).priorityMetrics, [
    "skeletalMuscleKg",
    "weightKg",
    "bodyFatPercent",
    "bodyFatKg",
  ]);
  assert.equal(compositionFocus("maintain", todayLossChange).bodyFatMetricsMissing, false);
});

test("loss-mode context keeps today's weight gain next to body-fat loss and muscle gain", async () => {
  const now = new Date("2027-01-01T07:30:00.000Z");
  const context = await collectAdviceContext(
    contextManager({
      inbodyRows: [
        {measuredDate: "2027-01-01", weightKg: 57.0, skeletalMuscleKg: 21.5, bodyFatKg: 17.6, bodyFatPercent: 30.9, bmi: 21.3},
        {measuredDate: "2026-12-21", weightKg: 56.6, skeletalMuscleKg: 21.0, bodyFatKg: 18.1, bodyFatPercent: 32.1, bmi: 21.5},
      ],
    }),
    "user",
    {goalMode: "loss", cycleEnabled: false},
    adviceWindow(now),
  );
  assert.deepEqual(context.inBodyChange, {
    previousMeasuredDate: "2026-12-21",
    weightKg: 0.4,
    skeletalMuscleKg: 0.5,
    bodyFatKg: -0.5,
    bodyFatPercentagePoints: -1.2,
    focus: {
      priorityMetrics: [
        "bodyFatPercent",
        "bodyFatKg",
        "skeletalMuscleKg",
        "weightKg",
      ],
      bodyFatMetricsMissing: false,
    },
  });
  assert.equal(context.inBodyMeasurements[0].bmi, 21.3);
});

test("loss-mode context flags missing body-fat values instead of judging by weight alone", async () => {
  const now = new Date("2027-01-01T07:30:00.000Z");
  const context = await collectAdviceContext(
    contextManager({
      inbodyRows: [
        {measuredDate: "2027-01-01", weightKg: 57.0, skeletalMuscleKg: 21.5, bodyFatKg: null, bodyFatPercent: null, bmi: null},
        {measuredDate: "2026-12-21", weightKg: 56.6, skeletalMuscleKg: 21.0, bodyFatKg: null, bodyFatPercent: null, bmi: null},
      ],
    }),
    "user",
    {goalMode: "loss", cycleEnabled: false},
    adviceWindow(now),
  );
  assert.deepEqual(context.inBodyChange.focus, {
    priorityMetrics: ["skeletalMuscleKg", "weightKg"],
    bodyFatMetricsMissing: true,
  });
  assert.equal(context.inBodyChange.bodyFatKg, null);
  assert.equal(context.inBodyChange.bodyFatPercentagePoints, null);
});

test("daily advice prompt judges loss mode by body-fat and muscle balance, not weight alone", () => {
  assert.match(
    SYSTEM_PROMPT,
    /goalMode가 loss\(감량\)이면 목표는 무조건적인 체중 감소가 아니라 체지방률·체지방량을 줄이면서 골격근량을 유지·증가시키는 체성분 균형\(재조성\)이다/,
  );
  assert.match(SYSTEM_PROMPT, /체지방률 변화\(%p\)와 체지방량 변화\(kg\)를 최우선 기준으로 삼고/);
  assert.match(SYSTEM_PROMPT, /체중 변화\(kg\)는 참고로만 쓴다/);
  assert.match(SYSTEM_PROMPT, /inBodyChange\.focus\.priorityMetrics 순서대로/);
  assert.match(SYSTEM_PROMPT, /bodyFatMetricsMissing이 true이면[\s\S]*체중 변화만으로 감량 성공·실패나 식사량 조절을 판단하지 말고/);
  assert.match(SYSTEM_PROMPT, /체중 증가 자체를 이유로 식사 분량이나 열량을 줄이라고 제안하거나/);
  assert.match(SYSTEM_PROMPT, /inBodyMeasurements의 bmi는 기록된 값이 있을 때만 참고한다/);
  assert.match(SYSTEM_PROMPT, /bodyFatKg ‘체지방량’, bodyFatPercentagePoints ‘체지방률’/);
  assert.match(
    SYSTEM_PROMPT,
    /bodyProfile은 사용자가 프로필에 선택 입력한 키\(heightCm, cm\)와 성별\(gender: female 여성, male 남성, other 기타\)/,
  );
  assert.match(
    SYSTEM_PROMPT,
    /bodyProfile에 없는 항목의 키·성별은 입력에 없는 것이므로 추정하거나 지어내지 않는다/,
  );
});

test("loss-mode advice request sends the body-composition-first context to Gemini", async (t) => {
  const saved = {};
  const builder = {
    insert: () => builder,
    values: (row) => {
      Object.assign(saved, row);
      return builder;
    },
    orIgnore: () => builder,
    execute: async () => {},
  };
  const repo = {
    findOneBy: async () => (saved.adviceDate ? {...saved, id: "one", createdAt: new Date()} : undefined),
    findOneByOrFail: async () => ({...saved, id: "one", createdAt: new Date()}),
    createQueryBuilder: () => builder,
  };
  const manager = {
    findOne: async () => ({goalMode: "loss", cycleEnabled: false}),
    getRepository: () => repo,
    query: async (sql) => {
      if (sql.includes('FROM "diary_entry"')) return [{recorded: 1}];
      if (sql.includes('FROM "daily_bowel_status"')) return [{days: 0}];
      if (sql.includes('FROM "inbody_record"')) {
        return [
          {measuredDate: "2027-01-01", weightKg: 57.0, skeletalMuscleKg: 21.5, bodyFatKg: 17.6, bodyFatPercent: 30.9, bmi: 21.3},
          {measuredDate: "2026-12-21", weightKg: 56.6, skeletalMuscleKg: 21.0, bodyFatKg: 18.1, bodyFatPercent: 32.1, bmi: 21.5},
        ];
      }
      return [];
    },
  };
  const source = {
    manager,
    getRepository: () => repo,
    transaction: async (work) => work(manager),
  };
  let payload;
  t.mock.method(globalThis, "fetch", async (_, options) => {
    payload = JSON.parse(options.body);
    return success();
  });
  await createService(source).generateToday("user");
  assert.equal(payload.systemInstruction.parts[0].text, SYSTEM_PROMPT);
  const context = JSON.parse(payload.contents[0].parts[0].text);
  assert.equal(context.goalMode, "loss");
  assert.deepEqual(context.inBodyChange, {
    previousMeasuredDate: "2026-12-21",
    weightKg: 0.4,
    skeletalMuscleKg: 0.5,
    bodyFatKg: -0.5,
    bodyFatPercentagePoints: -1.2,
    focus: {
      priorityMetrics: [
        "bodyFatPercent",
        "bodyFatKg",
        "skeletalMuscleKg",
        "weightKg",
      ],
      bodyFatMetricsMissing: false,
    },
  });
});

test("context sends profile height and gender only when the user entered them", async () => {
  const now = new Date("2027-01-01T07:30:00.000Z");
  const inbodyRows = [
    {measuredDate: "2027-01-01", weightKg: 57.0, skeletalMuscleKg: 21.5, bodyFatKg: 17.6, bodyFatPercent: 30.9, bmi: 21.3},
    {measuredDate: "2026-12-21", weightKg: 56.6, skeletalMuscleKg: 21.0, bodyFatKg: 18.1, bodyFatPercent: 32.1, bmi: 21.5},
  ];
  const withProfile = await collectAdviceContext(
    contextManager({inbodyRows, heightCm: 165, gender: "female"}),
    "user",
    {goalMode: "loss", cycleEnabled: false, heightCm: 165, gender: "female"},
    adviceWindow(now),
  );
  assert.deepEqual(withProfile.bodyProfile, {heightCm: 165, gender: "female"});
  assert.equal(withProfile.inBodyChange.focus.priorityMetrics[0], "bodyFatPercent");

  const emptyProfile = await collectAdviceContext(
    contextManager({inbodyRows}),
    "user",
    {goalMode: "loss", cycleEnabled: false, heightCm: null, gender: null},
    adviceWindow(now),
  );
  assert.equal("bodyProfile" in emptyProfile, false);

  const heightOnly = await collectAdviceContext(
    contextManager({inbodyRows, heightCm: 172}),
    "user",
    {goalMode: "maintain", cycleEnabled: false, heightCm: 172, gender: null},
    adviceWindow(now),
  );
  assert.deepEqual(heightOnly.bodyProfile, {heightCm: 172, gender: null});
});

test("daily advice request forwards height and gender to Gemini with the composition context", async (t) => {
  let saved;
  const builder = {
    insert: () => builder,
    values: (row) => {
      saved = row;
      return builder;
    },
    orIgnore: () => builder,
    execute: async () => {},
  };
  const repo = {
    findOneBy: async () => undefined,
    findOneByOrFail: async () => ({...saved, id: "one", createdAt: new Date()}),
    createQueryBuilder: () => builder,
  };
  const manager = {
    findOne: async () => ({goalMode: "loss", cycleEnabled: false, heightCm: 165, gender: "female"}),
    getRepository: () => repo,
    query: async (sql) => {
      if (sql.includes('FROM "diary_entry"')) return [{recorded: 1}];
      if (sql.includes('FROM "daily_bowel_status"')) return [{days: 0}];
      if (sql.includes('FROM "inbody_record"')) {
        return [
          {measuredDate: "2027-01-01", weightKg: 57.0, skeletalMuscleKg: 21.5, bodyFatKg: 17.6, bodyFatPercent: 30.9, bmi: 21.3},
          {measuredDate: "2026-12-21", weightKg: 56.6, skeletalMuscleKg: 21.0, bodyFatKg: 18.1, bodyFatPercent: 32.1, bmi: 21.5},
        ];
      }
      return [];
    },
  };
  const source = {
    manager,
    getRepository: () => repo,
    transaction: async (work) => work(manager),
  };
  let payload;
  t.mock.method(globalThis, "fetch", async (_, options) => {
    payload = JSON.parse(options.body);
    return success();
  });
  await createService(source).generateToday("user");
  const context = JSON.parse(payload.contents[0].parts[0].text);
  assert.deepEqual(context.bodyProfile, {heightCm: 165, gender: "female"});
  assert.equal(context.inBodyChange.bodyFatKg, -0.5);
  assert.equal(context.inBodyChange.focus.bodyFatMetricsMissing, false);
});
