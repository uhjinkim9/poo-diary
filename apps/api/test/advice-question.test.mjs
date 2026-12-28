import assert from "node:assert/strict";
import {createRequire} from "node:module";
import test from "node:test";
import {AdviceQuestionService} from "../dist-test/advice/advice/advice-question.service.js";
import {AdviceQuota, AI_BUSY, AI_CONGESTED, AI_GLOBAL_LIMIT} from "../dist-test/advice/advice/advice-quota.js";
import {AiAdviceService} from "../dist-test/advice/advice/ai-advice.service.js";
import {adviceWindow} from "../dist-test/advice/advice/advice-context.js";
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

function fixture(env = {}, {used = 0, cooldown = false, globalUsed = 0} = {}) {
  const date = adviceWindow(new Date(), 7).today;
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
      assert.equal(params[1].toISOString(), adviceWindow(params[2], 3).since.toISOString());
      return [{skeletalMuscleKg: 29.4}, {skeletalMuscleKg: 29.1}];
    }
    throw new Error("Unexpected SQL");
  };
  const manager = {query, getRepository: () => repo, findOne: async () => ({goalMode: "gain"})};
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
  const {service} = fixture({}, {used: 3});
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
