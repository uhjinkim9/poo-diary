import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import {Test} from "@nestjs/testing";
import {FastifyAdapter} from "@nestjs/platform-fastify";
import {hasMercuryAdminRole} from "../dist-test/admin-test/auth/admin-role.js";
import {AdminController} from "../dist-test/admin-test/admin/admin.controller.js";
import {AdminGuard} from "../dist-test/admin-test/admin/admin.guard.js";
import {AdminService} from "../dist-test/admin-test/admin/admin.service.js";
import {AuthService} from "../dist-test/admin-test/auth/auth.service.js";
import {
  parseAccessCursor,
  parseActiveMinutes,
  parseActivityDate,
  parseAdminDays,
  parseAfterCursor,
} from "../dist-test/admin-test/admin/admin-query.js";

const config = (baseUrl) => ({
  get: (key, fallback) => (key === "MERCURY_IDENTITY_API_URL" ? baseUrl : fallback),
});

test("only the Keycloak realm role mercury-admin opens the admin console", () => {
  assert.equal(
    hasMercuryAdminRole({realm_access: {roles: ["mercury-user", "mercury-admin"]}}),
    true,
  );
  assert.equal(hasMercuryAdminRole({realm_access: {roles: ["mercury-admin"]}}), true);
  assert.equal(hasMercuryAdminRole({realm_access: {roles: ["mercury-user"]}}), false);
  // 클라이언트 역할이나 DB의 과거 역할 기록은 관리자 판정에 쓰지 않는다.
  assert.equal(
    hasMercuryAdminRole({
      realm_access: {roles: ["mercury-user"]},
      resource_access: {"poo-diary-web": {roles: ["mercury-admin"]}},
    }),
    false,
  );
  assert.equal(hasMercuryAdminRole({}), false);
  assert.equal(hasMercuryAdminRole(null), false);
});

test("admin query parameters keep the curation limits", () => {
  assert.equal(parseAdminDays(undefined), 30);
  assert.equal(parseAdminDays("30"), 30);
  assert.equal(parseAdminDays("365", {max: 3650}), 365);
  assert.throws(() => parseAdminDays("0"));
  assert.throws(() => parseAdminDays("91"));
  assert.throws(() => parseAdminDays("abc"));
  assert.throws(() => parseAdminDays("365", {max: 90}));

  assert.equal(parseActivityDate(undefined), undefined);
  assert.equal(parseActivityDate("2026-12-29"), "2026-12-29");
  assert.throws(() => parseActivityDate("2026-02-30"));
  assert.throws(() => parseActivityDate("2026-12-29T00:00:00Z"));

  assert.equal(parseAfterCursor(undefined), undefined);
  assert.equal(parseAfterCursor("abc"), "abc");
  assert.throws(() => parseAfterCursor(""));
  assert.throws(() => parseAfterCursor("x".repeat(256)));

  const cursor =
    "2026-12-29T01:02:03.123456Z_aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
  assert.deepEqual(parseAccessCursor(cursor), {
    timestamp: "2026-12-29T01:02:03.123456Z",
    id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  });
  assert.throws(() => parseAccessCursor("2026-12-29T01:02:03Z_short"));

  assert.equal(parseActiveMinutes(undefined), 5);
  assert.equal(parseActiveMinutes("15"), 15);
  assert.throws(() => parseActiveMinutes("0"));
  assert.throws(() => parseActiveMinutes("61"));
});

test("admin account list joins poo-diary emails and keeps pagination", async () => {
  const calls = [];
  const monitoring = {
    accounts: async (after, date) => {
      calls.push({after, date});
      return {ids: ["user-1", "user-2"], nextCursor: "user-2"};
    },
    profiles: async (ids) => [
      {
        id: ids[0],
        email: "admin@example.com",
        displayName: "관리자",
        createdAt: "2026-01-02T03:04:05.000Z",
      },
    ],
  };
  const service = new AdminService(monitoring, config(""));
  const result = await service.accounts("user-0", "2026-12-29");
  assert.deepEqual(calls, [{after: "user-0", date: "2026-12-29"}]);
  assert.equal(result.date, "2026-12-29");
  assert.equal(result.nextCursor, "user-2");
  assert.deepEqual(result.accounts, [
    {
      id: "user-1",
      email: "admin@example.com",
      displayName: "관리자",
      createdAt: "2026-01-02T03:04:05.000Z",
    },
    {id: "user-2", email: null, displayName: null, createdAt: null},
  ]);
});

test("admin access log and inactive lists carry the account email", async () => {
  const monitoring = {
    accessLogs: async (after) => {
      assert.deepEqual(after, {timestamp: "2026-12-29T01:02:03.123456Z", id: "id"});
      return {
        logs: [
          {
            id: "log-1",
            mercuryUserId: "user-1",
            eventType: "access",
            createdAt: "2026-12-29T01:02:03.123456Z",
          },
        ],
        nextCursor: null,
      };
    },
    inactiveAccounts: async (days, after) => {
      assert.equal(days, 30);
      assert.equal(after, undefined);
      return {
        generatedAt: "2026-12-29T00:00:00.000Z",
        inactiveDays: 30,
        cutoff: "2026-11-29T00:00:00.000Z",
        accounts: [
          {
            id: "user-1",
            lastAccessedAt: "2026-10-01T00:00:00.000000Z",
            status: "DORMANT",
            dormantAt: "2026-09-30T00:00:00.000Z",
            inactiveForDays: 89,
          },
        ],
        nextCursor: "next-cursor",
      };
    },
    profiles: async () => [
      {
        id: "user-1",
        email: "someone@example.com",
        displayName: "누군가",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
  };
  const service = new AdminService(monitoring, config(""));

  const access = await service.accessLogs({
    timestamp: "2026-12-29T01:02:03.123456Z",
    id: "id",
  });
  assert.equal(access.logs[0].email, "someone@example.com");
  assert.equal(access.logs[0].displayName, "누군가");
  assert.equal(access.logs[0].eventType, "access");

  const inactive = await service.inactiveAccounts(30);
  assert.equal(inactive.cutoff, "2026-11-29T00:00:00.000Z");
  assert.equal(inactive.nextCursor, "next-cursor");
  assert.equal(inactive.accounts[0].email, "someone@example.com");
  assert.equal(inactive.accounts[0].status, "DORMANT");
  assert.equal(inactive.accounts[0].inactiveForDays, 89);
});

test("presence summary uses the admin access token against Mercury Identity", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({url: String(url), init});
    return new Response(
      JSON.stringify({
        observedAt: "2026-12-29T04:00:00.000Z",
        activeWithinMinutes: 5,
        activeUsers: 2,
        activeAppSessions: 3,
        byService: [
          {
            serviceCode: "poo-diary",
            activeUsers: 2,
            timeZones: {Asia_Seoul: 2},
          },
        ],
      }),
      {status: 200, headers: {"content-type": "application/json"}},
    );
  };
  try {
    const service = new AdminService(
      {},
      config("http://mercury-lab-identity-api:3001/"),
    );
    const result = await service.presenceSummary("admin-access-token", 10);
    assert.equal(requests.length, 1);
    assert.equal(
      requests[0].url,
      "http://mercury-lab-identity-api:3001/v1/admin/presence/summary?activeWithinMinutes=10",
    );
    assert.equal(requests[0].init.headers.authorization, "Bearer admin-access-token");
    assert.equal(result.status, "ready");
    assert.equal(result.activeUsers, 2);
    assert.equal(result.activeAppSessions, 3);
    assert.deepEqual(result.byService, [
      {serviceCode: "poo-diary", activeUsers: 2, timeZones: {Asia_Seoul: 2}},
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("presence summary reports forbidden and unavailable states", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("{}", {status: 403});
    const forbidden = await new AdminService({}, config("http://identity")).presenceSummary(
      "token",
    );
    assert.deepEqual(forbidden, {status: "forbidden"});

    globalThis.fetch = async () => new Response("{}", {status: 503});
    const unavailable = await new AdminService({}, config("http://identity")).presenceSummary(
      "token",
    );
    assert.deepEqual(unavailable, {status: "unavailable"});

    let called = false;
    globalThis.fetch = async () => {
      called = true;
      throw new Error("network down");
    };
    const failed = await new AdminService({}, config("")).presenceSummary("token");
    assert.deepEqual(failed, {status: "unavailable"});
    assert.equal(called, false, "no request when Identity URL is not configured");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

async function createAdminApp(access, adminService) {
  const moduleRef = await Test.createTestingModule({
    controllers: [AdminController],
    providers: [
      AdminGuard,
      {provide: AuthService, useValue: {resolveAdmin: async () => access}},
      {provide: AdminService, useValue: adminService},
    ],
  }).compile();
  const app = moduleRef.createNestApplication(new FastifyAdapter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

const adminAccess = {
  authenticated: true,
  admin: true,
  principal: {
    mercuryUserId: "admin-sub",
    email: "admin@example.com",
    displayName: "관리자",
  },
  accessToken: "admin-access-token",
};

function recordingAdminService() {
  const calls = [];
  return {
    calls,
    activity: async (days) => {
      calls.push(["activity", days]);
      return {totals: {registeredUsers: 3, activeUsers: 1}, daily: []};
    },
    accounts: async (after, date) => {
      calls.push(["accounts", after, date]);
      return {date: date ?? null, accounts: [], nextCursor: null};
    },
    accessLogs: async (after) => {
      calls.push(["accessLogs", after]);
      return {logs: [], nextCursor: null};
    },
    inactiveAccounts: async (days, after) => {
      calls.push(["inactive", days, after]);
      return {generatedAt: "", inactiveDays: days, cutoff: "", accounts: [], nextCursor: null};
    },
    presenceSummary: async (token, minutes) => {
      calls.push(["presence", token, minutes]);
      return {status: "ready"};
    },
  };
}

test("admin API answers 401 when logged out and 403 with the email for non-admins", async () => {
  const app = await createAdminApp(
    {authenticated: false, admin: false},
    recordingAdminService(),
  );
  try {
    const unauthorized = await app.inject({method: "GET", url: "/admin/me"});
    assert.equal(unauthorized.statusCode, 401);
  } finally {
    await app.close();
  }

  const forbiddenApp = await createAdminApp(
    {
      authenticated: true,
      admin: false,
      principal: {mercuryUserId: "user-sub", email: "user@example.com", displayName: null},
    },
    recordingAdminService(),
  );
  try {
    const forbidden = await forbiddenApp.inject({method: "GET", url: "/admin/me"});
    assert.equal(forbidden.statusCode, 403);
    assert.equal(forbidden.json().email, "user@example.com");
    const metrics = await forbiddenApp.inject({
      method: "GET",
      url: "/admin/metrics/activity",
    });
    assert.equal(metrics.statusCode, 403);
  } finally {
    await forbiddenApp.close();
  }
});

test("admin API returns the admin identity with no-store caching", async () => {
  const service = recordingAdminService();
  const app = await createAdminApp(adminAccess, service);
  try {
    const response = await app.inject({method: "GET", url: "/admin/me"});
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.deepEqual(response.json(), {
      admin: true,
      mercuryUserId: "admin-sub",
      email: "admin@example.com",
      displayName: "관리자",
    });
    assert.equal(service.calls.length, 0);
  } finally {
    await app.close();
  }
});

test("admin metric routes pass validated parameters to the service", async () => {
  const service = recordingAdminService();
  const app = await createAdminApp(adminAccess, service);
  try {
    const activity = await app.inject({
      method: "GET",
      url: "/admin/metrics/activity?days=7",
    });
    assert.equal(activity.statusCode, 200);
    assert.deepEqual(activity.json(), {
      totals: {registeredUsers: 3, activeUsers: 1},
      daily: [],
    });

    const accounts = await app.inject({
      method: "GET",
      url: "/admin/metrics/accounts?date=2026-12-29&after=cursor-1",
    });
    assert.equal(accounts.statusCode, 200);
    assert.equal(accounts.json().date, "2026-12-29");

    const access = await app.inject({
      method: "GET",
      url: "/admin/metrics/access?after=2026-12-29T01%3A02%3A03.123456Z_aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    });
    assert.equal(access.statusCode, 200);

    const inactive = await app.inject({
      method: "GET",
      url: "/admin/metrics/inactive?days=365&after=opaque-cursor",
    });
    assert.equal(inactive.statusCode, 200);

    const presence = await app.inject({
      method: "GET",
      url: "/admin/presence/summary?activeWithinMinutes=10",
    });
    assert.equal(presence.statusCode, 200);

    assert.deepEqual(service.calls, [
      ["activity", 7],
      ["accounts", "cursor-1", "2026-12-29"],
      [
        "accessLogs",
        {timestamp: "2026-12-29T01:02:03.123456Z", id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"},
      ],
      ["inactive", 365, "opaque-cursor"],
      ["presence", "admin-access-token", 10],
    ]);
  } finally {
    await app.close();
  }
});

test("admin metric routes reject invalid query values with 400", async () => {
  const service = recordingAdminService();
  const app = await createAdminApp(adminAccess, service);
  try {
    for (const url of [
      "/admin/metrics/activity?days=91",
      "/admin/metrics/accounts?date=2026-02-30",
      "/admin/metrics/access?after=not-a-cursor",
      "/admin/metrics/inactive?days=0",
      "/admin/presence/summary?activeWithinMinutes=61",
    ]) {
      const response = await app.inject({method: "GET", url});
      assert.equal(response.statusCode, 400, url);
    }
    assert.equal(service.calls.length, 0);
  } finally {
    await app.close();
  }
});
