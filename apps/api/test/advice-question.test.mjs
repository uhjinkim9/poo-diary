import assert from "node:assert/strict";
import {createRequire} from "node:module";
import test from "node:test";
import {AdviceQuestionService} from "../dist-test/advice/advice/advice-question.service.js";
import {AdviceQuota, AI_BUSY, AI_CONGESTED, AI_GLOBAL_LIMIT} from "../dist-test/advice/advice/advice-quota.js";
import {AiAdviceService} from "../dist-test/advice/advice/ai-advice.service.js";
import {adviceWindow} from "../dist-test/advice/advice/advice-context.js";
import {collectQuestionContext} from "../dist-test/advice/advice/advice-question-context.js";
import {QUESTION_SYSTEM_PROMPT} from "../dist-test/advice/advice/advice-prompts.js";

const require = createRequire(import.meta.url);
const timers = require("node:timers/promises");

const user = "account-never-sent";
const successfulAnswer = () => Response.json({
  candidates: [{
    finishReason: "STOP",
    content: {parts: [{text: JSON.stringify({answer: "운동 뒤 몸이 무거우면 잠깐 쉬어 보세요."})}]},
  }],
});

function fixture(env = {}, {used = 0, cooldown = false, globalUsed = 0, cycleEnabled = true, goalMode = "gain", heightCm = null, gender = null, inbodyRows = [{skeletalMuscleKg: 29.4}, {skeletalMuscleKg: 29.1}]} = {}) {
  const date = adviceWindow(new Date(), 7).today;
  const shiftDay = (offset) => new Date(Date.parse(date + "T00:00:00Z") + offset * 86_400_000).toISOString().slice(0, 10);
  const hour = 3_600_000;
  const rows = Array.from({length: used}, (_, i) => ({
    id: String(i), userId: user, questionDate: date, question: "질문", answer: "답변", createdAt: new Date(),
  }));
  let reserved = globalUsed;
  let questionReservations = 0;
  let minuteAttempts = 0;
  const leases = new Map();
  const cooledDownAccounts = new Set(cooldown ? [user] : []);
  const repo = {
    countBy: async (where) => rows.filter((row) => row.userId === where.userId && row.questionDate === where.questionDate).length,
    find: async ({where}) => rows.filter((row) => row.userId === where.userId && row.questionDate === where.questionDate),
    create: (item) => item,
    save: async (item) => {
      const row = {...item, id: "saved", createdAt: new Date()};
      rows.push(row);
      return row;
    },
    delete: async ({userId, questionDate}) => {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].userId === userId && rows[i].questionDate === questionDate) rows.splice(i, 1);
      }
    },
  };
  const query = async (sql, params = []) => {
    if (sql.includes('INSERT INTO "advice_question_gate"')) {
      assert.match(sql, /interval '10 seconds'/);
      if (leases.has(params[0])) return [];
      leases.set(params[0], params[1]);
      return [{coolingDown: cooledDownAccounts.has(params[0])}];
    }
    if (sql.includes('SET "token" = NULL')) {
      if (leases.get(params[0]) === params[1]) leases.delete(params[0]);
      return [];
    }
    if (sql.includes('FROM "advice_question_gate"')) {
      return leases.get(params[0]) === params[1] ? [{userId: params[0]}] : [];
    }
    if (sql.includes('SET "lastSuccess"')) {
      cooledDownAccounts.add(params[0]);
      return [];
    }
    if (sql.includes('INSERT INTO "advice_quota"')) {
      if (params[0] === "questions/day") {
        if (reserved >= params[2]) return [];
        questionReservations += 1;
        return [{used: ++reserved}];
      }
      assert.equal(params[0], "gemini/day");
      return [{used: 1}];
    }
    if (sql.includes('AS count FROM "advice_gemini_attempt"')) return [{count: minuteAttempts}];
    if (sql.includes('INSERT INTO "advice_gemini_attempt"')) {
      minuteAttempts++;
      return [];
    }
    if (sql.includes('DELETE FROM "advice_gemini_attempt"')) return [];
    if (sql.includes('FROM "diary_entry"')) {
      assert.equal(params[3], adviceWindow(params[2], 7).firstDay);
      return [{bowel: 11, loose: 2, hard: 0, pain: 1, meals: 15, workouts: 3, workedOutToday: true}];
    }
    if (sql.includes('FROM "inbody_record"')) {
      assert.equal(params[1].toISOString(), adviceWindow(params[2], 30).since.toISOString());
      assert.match(sql, /"bodyFatPercent"::float8/);
      return inbodyRows;
    }
    if (sql.includes('AS "mealKey"')) {
      const now = params[2].getTime();
      return [
        {mealKey: "meal-1", recordedAt: new Date(now - 3 * hour), tags: ["spicy", "meat"]},
        {mealKey: "meal-1", recordedAt: new Date(now - 3 * hour), tags: ["meat"]},
        {mealKey: "meal-2", recordedAt: new Date(now - 5 * hour), tags: ["water", "rice"]},
        {mealKey: "meal-3", recordedAt: new Date(now - 60 * hour), tags: ["rice", "eggs", "not-a-tag"]},
        {mealKey: "meal-4", recordedAt: new Date(now - 90 * hour), tags: ["rice", "water"]},
      ];
    }
    if (sql.includes('SELECT kind, "workoutDate"::text AS day')) {
      return [
        {kind: "climbing", day: shiftDay(-1)},
        {kind: "climbing", day: shiftDay(-2)},
        {kind: "strength", day: shiftDay(-2)},
        {kind: "not-a-kind", day: shiftDay(-3)},
      ];
    }
    if (sql.includes('FROM "menstrual_cycle"')) {
      assert.equal(params[1], date);
      return [
        {startedAt: shiftDay(-28), endedAt: shiftDay(-24)},
        {startedAt: shiftDay(-56), endedAt: shiftDay(-52)},
      ];
    }
    throw new Error("Unexpected SQL");
  };
  const manager = {query, getRepository: () => repo, findOne: async () => ({goalMode, cycleEnabled, heightCm, gender})};
  const source = {query, manager, getRepository: () => repo, transaction: (work) => work(manager)};
  const config = {get: (key) => ({
    NODE_ENV: "production", GEMINI_API_KEY: "fake-key", GEMINI_MODEL: "fake-model",
    ...env,
  })[key]};
  const ai = new AiAdviceService(config, source, new AdviceQuota(source, config));
  return {
    service: new AdviceQuestionService(source, config, ai),
    rows,
    date,
    stats: () => ({reserved, questionReservations}),
  };
}

test("enforces the five-question daily limit, cooldown, and trimmed input validation", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  await assert.rejects(fixture({}, {used: 5}).service.ask(user, "운동?"), {status: 429});
  await assert.rejects(fixture({}, {cooldown: true}).service.ask(user, "운동?"), {status: 429});
  await assert.rejects(fixture().service.ask(user, "   "), {status: 400});
  await assert.rejects(fixture().service.ask(user, "가".repeat(201)), {status: 400});
  assert.equal(fetch.mock.callCount(), 0);
});

test("enforces the global daily question limit before calling Gemini", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  const {service, rows} = fixture({}, {globalUsed: 100});
  await assert.rejects(service.ask(user, "운동?"), {status: 503, message: AI_GLOBAL_LIMIT});
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(rows.length, 0);
});

test("429, network errors, malformed responses and leaked identifiers do not debit a question", async (t) => {
  const {service} = fixture();
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, {status: 429}));
  await assert.rejects(service.ask(user, "운동?"), {status: 503, message: AI_BUSY});
  fetch.mock.mockImplementation(async () => { throw new Error("network failure"); });
  await assert.rejects(service.ask(user, "운동?"), {status: 502});
  fetch.mock.mockImplementation(async () => new Response("not-json"));
  await assert.rejects(service.ask(user, "운동?"), {status: 502});
  fetch.mock.mockImplementation(async () => Response.json({
    candidates: [{finishReason: "STOP", content: {parts: [{text: '{"answer":"loose 4회"}'}]}}],
  }));
  await assert.rejects(service.ask(user, "배변?"), {status: 502});
  assert.equal(fetch.mock.callCount(), 4);
  assert.equal((await service.today(user)).remaining, 5);
});

test("sends the actual question and only the permitted aggregates, then saves the model answer unchanged", async (t) => {
  const {service, date} = fixture({}, {used: 3});
  const question = "다음 주 냉동치료 일정 때문에 오늘 클라이밍을 가도 될까요?";
  const fetch = t.mock.method(globalThis, "fetch", async (_, request) => {
    const payload = JSON.parse(request.body);
    assert.equal(payload.systemInstruction.parts[0].text, QUESTION_SYSTEM_PROMPT);
    const [questionPart, contextPart] = payload.contents[0].parts;
    assert.equal(questionPart.text, `[사용자 질문]\n${question}`);
    assert.deepEqual(JSON.parse(contextPart.text.split("\n")[1]), {
      goalMode: "gain",
      summary: {bowel: 11, loose: 2, hard: 0, pain: 1, meals: 15, workouts: 3, workedOutToday: true},
      measurements: [{skeletalMuscleKg: 29.4}, {skeletalMuscleKg: 29.1}],
      meals: {
        recentTags: {meat: 1, rice: 1, spicy: 1, water: 1},
        topTags: {rice: 3, water: 2, meat: 1, eggs: 1, spicy: 1},
      },
      workouts: {days: 2, kinds: {climbing: 2, strength: 1}},
      cycle: {phase: "월경 전후 추정", expectedStart: date},
    });
    assert.equal(payload.generationConfig.maxOutputTokens, 1024);
    for (const forbidden of [user, "userId", "email", "displayName"]) {
      assert.ok(!request.body.includes(forbidden), forbidden);
    }
    return successfulAnswer();
  });
  const result = await service.ask(user, `  ${question}  `);
  assert.equal(result.used, 4);
  assert.equal(result.remaining, 1);
  assert.equal(result.item.question, question);
  assert.equal(result.item.answer, "운동 뒤 몸이 무거우면 잠깐 쉬어 보세요.");
  await assert.rejects(service.ask(user, "다시 운동?"), {status: 429});
  assert.equal(fetch.mock.callCount(), 1);
});

test("question prompt avoids generic medical disclaimers for everyday food questions and limits treatment guidance to direct medical questions", () => {
  assert.match(QUESTION_SYSTEM_PROMPT, /일상적인 질문에는 최근 7일 기록에 복통\(pain\)이나 묽은 변\(loose\)이 있더라도/);
  assert.match(QUESTION_SYSTEM_PROMPT, /‘전문 의료진과 상의하세요’, ‘병원에 가보세요’ 같은 상투적인 의료 면책 문구를 덧붙이지 말고/);
  assert.match(QUESTION_SYSTEM_PROMPT, /위장에 부담을 줄이는 현실적인 식단·섭취 팁으로 바로 답한다/);
  assert.match(QUESTION_SYSTEM_PROMPT, /시술·치료 일정이나 의료적 처치가 필요한 증상을 직접 물어본 경우에만/);
  assert.doesNotMatch(QUESTION_SYSTEM_PROMPT, /치료나 증상에 대한 개인별 판단이 필요한 경우/);
});

test("question prompt uses the 30-day inBody window and explains the meal, workout and cycle context", () => {
  assert.match(QUESTION_SYSTEM_PROMPT, /최근 30일 안에 측정한 최신 2건의 인바디/);
  assert.doesNotMatch(QUESTION_SYSTEM_PROMPT, /최근 3일 인바디/);
  assert.match(QUESTION_SYSTEM_PROMPT, /meals\.recentTags는 최근 2일 안에 먹은 식단 태그/);
  assert.match(QUESTION_SYSTEM_PROMPT, /meals\.topTags는 최근 7일 동안 자주 먹은 식단 태그/);
  assert.match(QUESTION_SYSTEM_PROMPT, /workouts\.kinds는 최근 7일 동안 한 운동 종목별 횟수/);
  assert.match(QUESTION_SYSTEM_PROMPT, /cycle\.phase는 현재 월경 주기 단계/);
  assert.match(QUESTION_SYSTEM_PROMPT, /질문에 실제로 맞닿을 때만/);
  assert.match(QUESTION_SYSTEM_PROMPT, /해당 맥락이 비어 있으면 그 영역은 언급하지 않는다/);
});

test("omits cycle context and skips the cycle query when the cycle preference is off", async (t) => {
  const {service} = fixture({}, {cycleEnabled: false});
  const fetch = t.mock.method(globalThis, "fetch", async (_, request) => {
    const [contextPart] = JSON.parse(request.body).contents[0].parts.slice(1);
    const context = JSON.parse(contextPart.text.split("\n")[1]);
    assert.equal("cycle" in context, false);
    assert.deepEqual(context.workouts, {days: 2, kinds: {climbing: 2, strength: 1}});
    return successfulAnswer();
  });
  const result = await service.ask(user, "오늘 뭐 먹지?");
  assert.equal(result.item.answer, "운동 뒤 몸이 무거우면 잠깐 쉬어 보세요.");
  assert.equal(fetch.mock.callCount(), 1);
});

test("drops identifiers and unknown tags from the question context", async (t) => {
  const {service} = fixture();
  const fetch = t.mock.method(globalThis, "fetch", async (_, request) => {
    const body = request.body;
    for (const forbidden of [user, "userId", "email", "displayName", "not-a-tag", "not-a-kind", "meal-1"]) {
      assert.ok(!body.includes(forbidden), forbidden);
    }
    return successfulAnswer();
  });
  await service.ask(user, "요즘 자주 먹는 게 뭐야?");
  assert.equal(fetch.mock.callCount(), 1);
});

test("a missing Gemini key returns 503 without debiting a question", async (t) => {
  const {service} = fixture({GEMINI_API_KEY: undefined});
  const fetch = t.mock.method(globalThis, "fetch");
  await assert.rejects(service.ask(user, "오늘은 어떻게 움직일까요?"), {status: 503});
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal((await service.today(user)).remaining, 5);
});

test("503 waits per Retry-After and retries the same model without double-debiting the question limit", async (t) => {
  const waits = t.mock.method(timers, "setTimeout", async () => {});
  const {service, stats} = fixture();
  const replies = [
    new Response(null, {status: 503, headers: {"Retry-After": "1"}}),
    new Response(null, {status: 503}),
    successfulAnswer(),
  ];
  const fetch = t.mock.method(globalThis, "fetch", async () => replies.shift());
  const result = await service.ask(user, "오늘 운동 강도는?");
  assert.equal(result.used, 1);
  assert.equal(result.remaining, 4);
  assert.equal(result.item.answer, "운동 뒤 몸이 무거우면 잠깐 쉬어 보세요.");
  assert.equal(fetch.mock.callCount(), 3);
  assert.deepEqual(
    fetch.mock.calls.map(({arguments: args}) => new URL(args[0]).pathname),
    Array(3).fill("/v1beta/models/fake-model:generateContent"),
  );
  assert.deepEqual(waits.mock.calls.map(({arguments: args}) => args[0]), [1000, 1500]);
  assert.equal(stats().questionReservations, 1);
});

test("503 after two retries without a fallback returns 503 instead of 502 and saves no question", async (t) => {
  const waits = t.mock.method(timers, "setTimeout", async () => {});
  const {service, rows, stats} = fixture();
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, {status: 503}));
  await assert.rejects(service.ask(user, "운동?"), {status: 503, message: AI_CONGESTED});
  assert.equal(fetch.mock.callCount(), 3);
  assert.deepEqual(waits.mock.calls.map(({arguments: args}) => args[0]), [1500, 1500]);
  assert.equal(stats().questionReservations, 1);
  assert.equal(rows.length, 0);
  assert.equal((await service.today(user)).remaining, 5);
});

test("503 after retries tries the configured fallback, and a 503 there is still returned as 503", async (t) => {
  const waits = t.mock.method(timers, "setTimeout", async () => {});
  const {service, stats} = fixture({GEMINI_FALLBACK_MODEL: "fake-fallback"});
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, {status: 503}));
  await assert.rejects(service.ask(user, "운동?"), {status: 503, message: AI_CONGESTED});
  assert.deepEqual(
    fetch.mock.calls.map(({arguments: args}) => new URL(args[0]).pathname),
    [
      "/v1beta/models/fake-model:generateContent",
      "/v1beta/models/fake-model:generateContent",
      "/v1beta/models/fake-model:generateContent",
      "/v1beta/models/fake-fallback:generateContent",
    ],
  );
  assert.deepEqual(waits.mock.calls.map(({arguments: args}) => args[0]), [1500, 1500]);
  assert.equal(stats().questionReservations, 1);
});

test("404 on the primary model uses the configured fallback immediately and succeeds", async (t) => {
  const waits = t.mock.method(timers, "setTimeout", async () => {});
  const {service, rows} = fixture({GEMINI_FALLBACK_MODEL: "fake-fallback"});
  const replies = [new Response(null, {status: 404}), successfulAnswer()];
  const fetch = t.mock.method(globalThis, "fetch", async () => replies.shift());
  const result = await service.ask(user, "운동?");
  assert.equal(result.remaining, 4);
  assert.equal(result.item.answer, "운동 뒤 몸이 무거우면 잠깐 쉬어 보세요.");
  assert.equal(rows[0].model, "fake-fallback");
  assert.deepEqual(
    fetch.mock.calls.map(({arguments: args}) => new URL(args[0]).pathname),
    [
      "/v1beta/models/fake-model:generateContent",
      "/v1beta/models/fake-fallback:generateContent",
    ],
  );
  assert.equal(waits.mock.callCount(), 0);
});

test("reset checks all authorization modes and removes only this account's current date", async () => {
  const denied = fixture({}, {used: 1});
  assert.equal((await denied.service.today(user)).canReset, false);
  await assert.rejects(denied.service.reset(user), {status: 403});
  for (const env of [
    {NODE_ENV: "development"}, {AI_QUESTION_RESET_ENABLED: "true"},
    {AI_QUESTION_RESET_USER_IDS: `other, ${user} , third`},
  ]) {
    const {service, rows, date} = fixture(env, {used: 1});
    rows.push({...rows[0], userId: "other"}, {...rows[0], questionDate: "2000-01-01"});
    assert.equal((await service.today(user)).canReset, true);
    assert.deepEqual(await service.reset(user), {
      questionDate: date, dailyLimit: 5, used: 0, remaining: 5, canReset: true, items: [],
    });
    assert.equal(rows.length, 2);
  }
});

test("question summaries cover seven Seoul calendar dates across month boundaries", () => {
  const window = adviceWindow(new Date("2026-12-01T15:00:00Z"), 7);
  assert.equal(window.today, "2026-12-02");
  assert.equal(window.firstDay, "2026-11-26");
  assert.equal(window.since.toISOString(), "2026-11-25T15:00:00.000Z");
});

test("concurrent requests share the account gate and the project minute budget", {timeout: 3000}, async (t) => {
  const {service, rows} = fixture({AI_GEMINI_RPM_LIMIT: "1"});
  let entered;
  const fetching = new Promise((resolve) => { entered = resolve; });
  let finish;
  const answer = new Promise((resolve) => { finish = resolve; });
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    entered();
    return answer;
  });
  const first = service.ask(user, "배변?");
  await fetching;
  await assert.rejects(service.ask(user, "운동?"), {status: 429});
  finish(successfulAnswer());
  await first;
  await assert.rejects(service.ask("other", "운동?"), {status: 503, message: AI_BUSY});
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(rows.length, 1);
});

test("question context keeps only the top tags for the week and the last two days", async () => {
  const now = new Date("2026-12-29T03:00:00Z");
  const window = adviceWindow(now, 7);
  const manager = {
    query: async (sql) => {
      if (sql.includes('AS "mealKey"')) {
        return [
          {mealKey: "a", recordedAt: new Date(now.getTime() - 3_600_000), tags: ["meat", "eggs", "fish", "dairy", "vegetables", "fruits", "rice", "bread", "noodles", "legumes"]},
          {mealKey: "a", recordedAt: new Date(now.getTime() - 3_600_000), tags: ["meat"]},
          {mealKey: "b", recordedAt: new Date(now.getTime() - 70 * 3_600_000), tags: ["legumes", "noodles"]},
        ];
      }
      if (sql.includes('SELECT kind, "workoutDate"::text AS day')) return [];
      throw new Error("Unexpected SQL");
    },
  };
  const context = await collectQuestionContext(manager, user, {goalMode: "gain", cycleEnabled: false}, window);
  assert.equal("cycle" in context, false);
  assert.deepEqual(context.workouts, {days: 0, kinds: {}});
  assert.deepEqual(context.meals.topTags, {legumes: 2, noodles: 2, meat: 1, eggs: 1, fish: 1, dairy: 1});
  assert.deepEqual(context.meals.recentTags, {meat: 1, eggs: 1, fish: 1, dairy: 1, vegetables: 1, fruits: 1, rice: 1, bread: 1});
});

test("question context reports the current cycle phase and its estimate", async () => {
  const now = new Date("2026-12-29T03:00:00Z");
  const window = adviceWindow(now, 7);
  const managerFor = (cycles) => ({
    query: async (sql) => {
      if (sql.includes('AS "mealKey"')) return [];
      if (sql.includes('SELECT kind, "workoutDate"::text AS day')) return [];
      if (sql.includes('FROM "menstrual_cycle"')) return cycles;
      throw new Error("Unexpected SQL");
    },
  });
  const profile = {goalMode: "maintain", cycleEnabled: true};
  const current = await collectQuestionContext(managerFor([{startedAt: "2026-12-27", endedAt: null}]), user, profile, window);
  assert.deepEqual(current.cycle, {phase: "월경 중", expectedStart: null});
  const before = await collectQuestionContext(managerFor([
    {startedAt: "2026-12-01", endedAt: "2026-12-05"},
    {startedAt: "2026-11-03", endedAt: "2026-11-07"},
  ]), user, profile, window);
  assert.deepEqual(before.cycle, {phase: "월경 전후 추정", expectedStart: "2026-12-29"});
  const after = await collectQuestionContext(managerFor([
    {startedAt: "2026-12-10", endedAt: "2026-12-14"},
    {startedAt: "2026-11-12", endedAt: "2026-11-16"},
  ]), user, profile, window);
  assert.deepEqual(after.cycle, {phase: "월경 종료 후", expectedStart: "2027-01-07"});
  const empty = await collectQuestionContext(managerFor([]), user, profile, window);
  assert.equal("cycle" in empty, false);
});

test("loss-mode question answers rank body-fat percentage and mass above weight and include body fat percent", async (t) => {
  const measurements = [
    {weightKg: 57.0, skeletalMuscleKg: 21.5, bodyFatKg: 17.6, bodyFatPercent: 30.9},
    {weightKg: 56.6, skeletalMuscleKg: 21.0, bodyFatKg: 18.1, bodyFatPercent: 32.1},
  ];
  const {service} = fixture({}, {goalMode: "loss", inbodyRows: measurements});
  const fetch = t.mock.method(globalThis, "fetch", async (_, request) => {
    const payload = JSON.parse(request.body);
    assert.equal(payload.systemInstruction.parts[0].text, QUESTION_SYSTEM_PROMPT);
    const context = JSON.parse(payload.contents[0].parts[1].text.split("\n")[1]);
    assert.equal(context.goalMode, "loss");
    assert.deepEqual(context.measurements, measurements);
    return successfulAnswer();
  });
  await service.ask(user, "체중이 늘었는데 감량이 안 된 걸까요?");
  assert.equal(fetch.mock.callCount(), 1);
});

test("question prompt explains loss-mode body composition priority and missing body-fat fallback", () => {
  assert.match(QUESTION_SYSTEM_PROMPT, /measurements는 최근 30일 안에 측정한 최신 2건의 인바디를 최근 측정 순으로 담고/);
  assert.match(QUESTION_SYSTEM_PROMPT, /weightKg\(체중\), skeletalMuscleKg\(골격근량\), bodyFatKg\(체지방량\), bodyFatPercent\(체지방률\)/);
  assert.match(
    QUESTION_SYSTEM_PROMPT,
    /goalMode가 loss\(감량\)이면 체중 감소가 아니라 체지방률·체지방량과 골격근량의 균형\(체성분 재조성\)을 최우선 기준으로 답하고/,
  );
  assert.match(QUESTION_SYSTEM_PROMPT, /체중 증감만으로 감량 성공·실패나 식사량 조절을 단정하지 않는다/);
  assert.match(QUESTION_SYSTEM_PROMPT, /체지방률·체지방량 값이 없으면 체중만으로 평가하지 말고 체지방 수치는 기록에 없다고 밝힌다/);
  assert.match(
    QUESTION_SYSTEM_PROMPT,
    /bodyProfile은 프로필에 선택 입력한 키\(heightCm, cm\)와 성별\(gender: female 여성, male 남성, other 기타\)/,
  );
  assert.match(QUESTION_SYSTEM_PROMPT, /bodyProfile에 없는 키·성별은 추정하지 않는다/);
});

test("question context includes profile height and gender only when entered", async (t) => {
  const measurements = [
    {weightKg: 57.0, skeletalMuscleKg: 21.5, bodyFatKg: 17.6, bodyFatPercent: 30.9},
    {weightKg: 56.6, skeletalMuscleKg: 21.0, bodyFatKg: 18.1, bodyFatPercent: 32.1},
  ];
  const withProfile = fixture({}, {goalMode: "loss", heightCm: 165, gender: "female", inbodyRows: measurements});
  const fetch = t.mock.method(globalThis, "fetch", async (_, request) => {
    const context = JSON.parse(JSON.parse(request.body).contents[0].parts[1].text.split("\n")[1]);
    assert.deepEqual(context.bodyProfile, {heightCm: 165, gender: "female"});
    assert.equal(context.goalMode, "loss");
    return successfulAnswer();
  });
  await withProfile.service.ask(user, "체지방률이 줄었는데 체중이 늘었어요.");
  assert.equal(fetch.mock.callCount(), 1);
  fetch.mock.restore();

  const withoutProfile = fixture({}, {goalMode: "maintain"});
  const fetchWithout = t.mock.method(globalThis, "fetch", async (_, request) => {
    const context = JSON.parse(JSON.parse(request.body).contents[0].parts[1].text.split("\n")[1]);
    assert.equal("bodyProfile" in context, false);
    return successfulAnswer();
  });
  await withoutProfile.service.ask(user, "오늘 뭐 먹지?");
  assert.equal(fetchWithout.mock.callCount(), 1);
});
