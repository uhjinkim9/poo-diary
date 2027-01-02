import assert from "node:assert/strict";
import test from "node:test";
import {DataSource} from "typeorm";
import {AuthService} from "../dist-test/auth/auth/auth.service.js";
import {AppSessionEntity, MercuryUserEntity} from "../dist-test/auth/auth/auth.entities.js";

function fixture() {
  const session = {
    idHash: "hash", mercuryUserId: "u", lastSeenAt: new Date(),
    accessTokenEncrypted: "old", expiresAt: new Date(Date.now() + 600000),
    accessTokenExpiresAt: new Date(Date.now() + 120000),
  };
  const calls = [];
  const repo = {
    findOne: async ({lock}) => {
      calls.push(lock ? "session:" + lock.mode : "snapshot");
      return session;
    },
    save: async () => calls.push("save"),
    delete: async () => calls.push("delete"),
  };
  const user = {accountStatus: "ACTIVE"};
  const db = {
    transaction: async work => {
      calls.push("transaction");
      return work({
        getRepository: () => repo,
        findOne: async (_, {lock}) => {
          calls.push("user:" + lock.mode);
          return user;
        },
      });
    },
  };
  const auth = new AuthService({}, db, {}, {findOne: async () => user}, {}, {});
  Object.defineProperty(auth, "cookieNames", {value: {session: "sid"}});
  Object.assign(auth, {
    parseCookies: () => ({sid: "cookie"}), hash: () => "hash",
    findActiveSession: async () => session,
    decrypt: x => x, encrypt: x => x, requirePlatformRole() {},
    exchangeToken: async () => {
      calls.push("exchange");
      return {access_token: "new", refresh_token: "refresh", expires_in: 300};
    },
    verifyJwt: async () => ({sub: "u", realm_access: {roles: ["mercury-admin"]}}),
  });
  return {auth, session, calls, user};
}

test("TypeORM emits a single unlocked active-account join and a conditional touch", async () => {
  const db = new DataSource({type: "postgres", entities: [AppSessionEntity, MercuryUserEntity]});
  await db.buildMetadatas();
  const queries = [];
  const runner = db.createQueryRunner();
  runner.query = async (sql, params) => {
    queries.push({sql, params});
    return {records: [], affected: 0};
  };
  const {auth, session} = fixture();
  delete auth.findActiveSession;
  auth.sessions = runner.manager.getRepository(AppSessionEntity);
  assert.equal(await auth.resolveSession({}), null);
  assert.equal(queries.length, 1);
  assert.match(queries[0].sql, /INNER JOIN "mercury_user".*"accountStatus" = /);
  assert.doesNotMatch(queries[0].sql, /FOR UPDATE|FOR SHARE/);
  assert.deepEqual(queries[0].params, ["hash", "ACTIVE"]);
  await auth.touchLastSeen(session, session.lastSeenAt.getTime() + 300000);
  assert.match(queries[1].sql, /UPDATE "app_session".*WHERE "idHash" = .*"lastSeenAt" IS NULL OR "lastSeenAt" <= /);
});

test("valid session skips writes and transactions, expired session is denied", async () => {
  const {auth, session, calls} = fixture();
  assert.deepEqual(await auth.resolvePrincipal({}), {mercuryUserId: "u"});
  assert.equal((await auth.resolveAdmin({})).admin, true);
  session.expiresAt = new Date(0);
  assert.equal(await auth.resolvePrincipal({}), null);
  assert.deepEqual(calls, []);
});

test("stale activity is coalesced without blocking authentication", async () => {
  const {auth, session} = fixture();
  session.lastSeenAt = new Date(0);
  let finish;
  let writes = 0;
  auth.sessions = {
    createQueryBuilder() { return this; }, update() { return this; },
    set() { return this; }, where() { return this; }, andWhere() { return this; },
    execute() { writes++; return new Promise(resolve => { finish = resolve; }); },
  };
  await Promise.all([auth.resolvePrincipal({}), auth.resolvePrincipal({})]);
  assert.equal(writes, 1);
  finish();
  await Promise.resolve();
  assert.equal(auth.pendingTouches.size, 0);
});

const refreshCalls = ["transaction", "snapshot", "user:pessimistic_write",
  "session:pessimistic_write", "exchange", "save"];

test("near expiry refresh returns the new session without a second transaction", async () => {
  const {auth, session, calls} = fixture();
  session.accessTokenExpiresAt = new Date(Date.now() + 10000);
  const timing = {didRefresh: false};
  assert.equal((await auth.resolveSession({}, true, timing)).accessTokenEncrypted, "new");
  assert.equal(timing.didRefresh, true);
  assert.deepEqual(calls, refreshCalls);
});

test("refresh rechecks dormancy after acquiring the user lock", async () => {
  const {auth, user, session, calls} = fixture();
  session.accessTokenExpiresAt = new Date(0);
  user.accountStatus = "DORMANT";
  assert.deepEqual(await auth.resolveAdmin({}), {authenticated: false, admin: false});
  assert.deepEqual(calls, refreshCalls.slice(0, 3));
});

test("presence retries a rejected token once using the refreshed session", async () => {
  const {auth, calls} = fixture();
  const tokens = [];
  auth.mercuryIdentity.reportPresence = async token => {
    tokens.push(token);
    return 401;
  };
  await auth.reportPresence({}, "UTC");
  assert.deepEqual(tokens, ["old", "new"]);
  assert.deepEqual(calls, refreshCalls);
});
