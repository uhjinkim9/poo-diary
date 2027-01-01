import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import {RequestMethod, UnauthorizedException} from "@nestjs/common";
import {deletePooDiaryAccountData} from "../dist-test/account-deletion/auth/account-deletion.js";
import {AuthService} from "../dist-test/account-deletion/auth/auth.service.js";
import {UsersController} from "../dist-test/account-deletion/auth/users.controller.js";

const EXPECTED_DELETE_ORDER = [
  "strength_set",
  "climbing_result",
  "cardio_record",
  "diary_entry",
  "daily_bowel_status",
  "food_entry",
  "workout_session",
  "menstrual_cycle",
  "inbody_record",
  "daily_advice",
  "advice_questions",
  "advice_question_gate",
  "suggestion_hide",
  "popup_notice_dismissal",
  "discord_reminder_delivery",
  "discord_reminder_setting",
  "account_link",
  "app_session",
  "account_access_log",
  "account_audit_log",
  "oidc_auth_transaction",
  "legacy_device_user",
  "mercury_user",
];

function createAuthService({resolve, env} = {}) {
  const calls = [];
  const findOneCalls = [];
  const manager = {
    findOne: async (_entity, options) => {
      findOneCalls.push(options);
      return {id: "mercury-1"};
    },
    query: async (sql, params) => {
      calls.push({sql, params});
      if (sql.includes('FROM "account_link"')) {
        return [{legacy_device_user_id: "legacy-1"}];
      }
      return [];
    },
  };
  let transactions = 0;
  const dataSource = {
    transaction: async (work) => {
      transactions += 1;
      return work(manager);
    },
  };
  const config = {
    get: (key) => (key === "NODE_ENV" ? env : undefined),
  };
  const service = new AuthService(config, dataSource, {}, {}, {}, {});
  service.resolvePrincipal = resolve ?? (async () => ({mercuryUserId: "mercury-1"}));
  return {
    service,
    calls,
    findOneCalls,
    getTransactions: () => transactions,
  };
}

test("앱 탈퇴는 사용자와 연결된 모든 푸 다이어리 테이블을 FK 순서대로 지운다", async () => {
  const calls = [];
  const manager = {
    query: async (sql, params) => {
      calls.push({sql, params});
      return [];
    },
  };

  await deletePooDiaryAccountData(manager, "mercury-1", [
    "legacy-1",
    " legacy-1 ",
    "",
  ]);

  const tables = calls.map(
    ({sql}) => /^DELETE FROM "([^"]+)"/.exec(sql)?.[1],
  );
  assert.deepEqual(tables, EXPECTED_DELETE_ORDER);

  // 삭제 순서: workout_session 하위 기록 → 기록 → account_link → 로그 → 계정
  assert.ok(tables.indexOf("strength_set") < tables.indexOf("workout_session"));
  assert.ok(tables.indexOf("climbing_result") < tables.indexOf("workout_session"));
  assert.ok(tables.indexOf("cardio_record") < tables.indexOf("workout_session"));
  assert.ok(tables.indexOf("account_link") < tables.indexOf("mercury_user"));
  assert.ok(tables.indexOf("legacy_device_user") < tables.indexOf("mercury_user"));

  const byTable = Object.fromEntries(
    calls.map((call) => [/^DELETE FROM "([^"]+)"/.exec(call.sql)[1], call]),
  );

  // 레거시 기기 ID 컬럼이 있는 테이블은 mercuryUserId와 legacy userId를 모두 지운다.
  for (const table of [
    "diary_entry",
    "daily_bowel_status",
    "food_entry",
    "workout_session",
    "menstrual_cycle",
    "suggestion_hide",
    "discord_reminder_delivery",
    "discord_reminder_setting",
    "account_link",
  ]) {
    assert.deepEqual(
      byTable[table].params,
      ["mercury-1", ["legacy-1"]],
      table,
    );
  }

  // userId가 mercury_user를 가리키는 테이블은 mercuryUserId로만 지운다.
  for (const table of [
    "inbody_record",
    "daily_advice",
    "advice_questions",
    "advice_question_gate",
    "popup_notice_dismissal",
  ]) {
    assert.deepEqual(byTable[table].params, ["mercury-1"], table);
    assert.match(byTable[table].sql, /"userId" = \$1/);
  }

  assert.deepEqual(byTable.oidc_auth_transaction.params, [["legacy-1"]]);
  assert.deepEqual(byTable.legacy_device_user.params, [["legacy-1"]]);
  assert.deepEqual(byTable.mercury_user.params, ["mercury-1"]);

  // 식별자를 SQL 문자열에 직접 끼워 넣지 않고 파라미터로만 바인딩한다.
  for (const {sql} of calls) {
    assert.equal(sql.includes("mercury-1"), false, sql);
    assert.equal(sql.includes("legacy-1"), false, sql);
    assert.match(sql, /\$1/);
  }
});

test("연결된 레거시 기기 사용자가 없어도 빈 목록으로 안전하게 삭제한다", async () => {
  const calls = [];
  const manager = {
    query: async (sql, params) => {
      calls.push({sql, params});
      return [];
    },
  };

  await deletePooDiaryAccountData(manager, "mercury-2");

  const diary = calls.find(({sql}) => sql.startsWith('DELETE FROM "diary_entry"'));
  assert.deepEqual(diary.params, ["mercury-2", []]);
  const legacy = calls.find(({sql}) =>
    sql.startsWith('DELETE FROM "legacy_device_user"'),
  );
  assert.deepEqual(legacy.params, [[]]);
});

test("앱 탈퇴는 계정을 잠그고 레거시 기록까지 지운 뒤 앱 세션 쿠키만 만료한다", async () => {
  const ctx = createAuthService();

  const result = await ctx.service.deleteAccount({headers: {cookie: ""}});

  assert.equal(result.deleted, true);
  // Keycloak 로그아웃(end_session)으로 보내지 않는다. 통합계정 로그인은 유지된다.
  assert.equal(result.location, undefined);
  assert.equal(ctx.getTransactions(), 1);
  assert.equal(ctx.findOneCalls.length, 1);
  assert.deepEqual(ctx.findOneCalls[0], {
    where: {id: "mercury-1"},
    lock: {mode: "pessimistic_write"},
  });

  // 연결된 레거시 기기 사용자를 먼저 조회해 삭제에 넘긴다.
  assert.match(ctx.calls[0].sql, /^SELECT "legacy_device_user_id" FROM "account_link"/);
  assert.deepEqual(ctx.calls[0].params, ["mercury-1"]);
  const diary = ctx.calls.find(({sql}) =>
    sql.startsWith('DELETE FROM "diary_entry"'),
  );
  assert.deepEqual(diary.params, ["mercury-1", ["legacy-1"]]);

  // 마지막에는 mercury_user를 지운다.
  const last = ctx.calls[ctx.calls.length - 1];
  assert.match(last.sql, /^DELETE FROM "mercury_user"/);
  assert.deepEqual(last.params, ["mercury-1"]);

  const sessionCookie = result.cookies.find((cookie) =>
    cookie.startsWith("poo_diary_session="),
  );
  assert.ok(sessionCookie);
  assert.match(sessionCookie, /Max-Age=0/);
  assert.equal(sessionCookie.includes("__Host-"), false);

  assert.ok(
    result.cookies.some(
      (cookie) =>
        cookie.startsWith("poo_diary_sso_hint=;") && cookie.includes("Max-Age=0"),
    ),
  );
  const logoutCookie = result.cookies.find((cookie) =>
    cookie.startsWith("poo_diary_logout=1"),
  );
  assert.ok(logoutCookie);
  assert.match(logoutCookie, /Max-Age=300/);
});

test("운영 환경에서는 __Host- 세션 쿠키를 Secure 속성과 함께 만료한다", async () => {
  const ctx = createAuthService({env: "production"});

  const result = await ctx.service.deleteAccount({});

  const sessionCookie = result.cookies.find((cookie) =>
    cookie.startsWith("__Host-poo_diary_session="),
  );
  assert.ok(sessionCookie);
  assert.match(sessionCookie, /Max-Age=0/);
  assert.match(sessionCookie, /Secure/);
});

test("로그인하지 않은 요청은 앱 탈퇴를 거부하고 아무것도 지우지 않는다", async () => {
  const ctx = createAuthService({resolve: async () => null});

  await assert.rejects(
    () => ctx.service.deleteAccount({}),
    (error) =>
      error instanceof UnauthorizedException &&
      /로그인이 필요합니다/.test(error.message),
  );
  assert.equal(ctx.getTransactions(), 0);
  assert.equal(ctx.calls.length, 0);
});

test("DELETE /users/me 라우트와 캐시 금지 응답이 등록되어 있다", () => {
  assert.equal(Reflect.getMetadata("path", UsersController), "users");
  const handler = UsersController.prototype.deleteAccount;
  assert.equal(typeof handler, "function");
  assert.equal(Reflect.getMetadata("path", handler), "me");
  assert.equal(Reflect.getMetadata("method", handler), RequestMethod.DELETE);
  assert.equal(Reflect.getMetadata("__httpCode__", handler), 200);
  const headers = Reflect.getMetadata("__headers__", handler) ?? [];
  assert.ok(
    headers.some(
      (header) =>
        header.args?.["Cache-Control"] === "no-store" ||
        header.args?.CacheControl === "no-store" ||
        header.name === "Cache-Control",
    ),
    JSON.stringify(headers),
  );
});
