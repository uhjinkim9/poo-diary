import assert from "node:assert/strict";
import test from "node:test";
import {
  bodyLimitForRoute,
  EXPORT_IMPORT_BODY_LIMIT_BYTES,
  GLOBAL_RATE_LIMIT,
  isRateLimitExcludedPath,
  strictRateLimitForRoute,
} from "../dist-test/security/common/security.js";

test("global limit is 120 requests per minute", () => {
  assert.equal(GLOBAL_RATE_LIMIT.max, 120);
  assert.equal(GLOBAL_RATE_LIMIT.timeWindow, "1 minute");
});

test("AI, feedback, login, export and account deletion routes get stricter limits", () => {
  assert.deepEqual(strictRateLimitForRoute("POST", "/advice/today/generate"), {
    max: 10,
    timeWindow: "1 minute",
  });
  assert.equal(strictRateLimitForRoute("POST", "/advice/questions").max, 10);
  assert.equal(strictRateLimitForRoute("POST", "/feedback").max, 5);
  assert.equal(strictRateLimitForRoute("GET", "/export").max, 10);
  assert.equal(strictRateLimitForRoute("POST", "/export/import").max, 5);
  assert.equal(strictRateLimitForRoute("POST", "/export/import/").max, 5);
  assert.equal(strictRateLimitForRoute("GET", "/export/import"), undefined);
  assert.equal(strictRateLimitForRoute("POST", "/export"), undefined);
  assert.equal(strictRateLimitForRoute("GET", "/auth/login").max, 20);
  assert.equal(strictRateLimitForRoute("GET", "/auth/oidc/login").max, 20);
  assert.equal(strictRateLimitForRoute("DELETE", "/users/me").max, 5);
  assert.equal(strictRateLimitForRoute("DELETE", "/users/me/").max, 5);
  // 메서드가 다르면 일반 한도를 쓴다.
  assert.equal(strictRateLimitForRoute("GET", "/users/me"), undefined);
  assert.equal(strictRateLimitForRoute("PATCH", "/users/me"), undefined);
  assert.equal(strictRateLimitForRoute("GET", "/advice/today/generate"), undefined);
  assert.equal(strictRateLimitForRoute("GET", "/export.csv"), undefined);
  assert.equal(strictRateLimitForRoute("GET", "/diary"), undefined);
});

test("only the import route gets a larger body limit than the Fastify default", () => {
  assert.equal(EXPORT_IMPORT_BODY_LIMIT_BYTES, 12 * 1024 * 1024);
  assert.equal(
    bodyLimitForRoute("POST", "/export/import"),
    EXPORT_IMPORT_BODY_LIMIT_BYTES,
  );
  assert.equal(
    bodyLimitForRoute(["POST"], "/export/import/"),
    EXPORT_IMPORT_BODY_LIMIT_BYTES,
  );
  assert.equal(bodyLimitForRoute("GET", "/export/import"), undefined);
  assert.equal(bodyLimitForRoute("POST", "/export"), undefined);
  assert.equal(bodyLimitForRoute("POST", "/diary"), undefined);
});

test("health, metrics and docs stay outside the rate limit", () => {
  for (const path of [
    "/health",
    "/health?probe=1",
    "/api/health",
    "/metrics",
    "/api/metrics/",
    "/api/docs",
    "/api/docs/static/swagger-ui.css",
  ]) {
    assert.equal(isRateLimitExcludedPath(path), true, path);
  }
  for (const path of ["/diary", "/health-report", "/advice/today"]) {
    assert.equal(isRateLimitExcludedPath(path), false, path);
  }
});
