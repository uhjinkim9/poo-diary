import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { Test } from "@nestjs/testing";
import { FastifyAdapter } from "@nestjs/platform-fastify";
import {
  isExcludedMetricsPath,
  metricsRegistry,
  normalizeMetricPath,
  recordHttpRequest,
  resolveRouteLabel,
} from "../dist-test/metrics.js";
import { MetricsService } from "../dist-test/metrics.service.js";
import { MetricsModule } from "../dist-test/metrics.module.js";

test("normalizes a path without query string or trailing slash", () => {
  assert.equal(normalizeMetricPath("/diary/123?foo=bar"), "/diary/123");
  assert.equal(normalizeMetricPath("/metrics/"), "/metrics");
  assert.equal(normalizeMetricPath("/"), "/");
});

test("excludes health and metrics scrapes from traffic", () => {
  assert.equal(isExcludedMetricsPath("/health"), true);
  assert.equal(isExcludedMetricsPath("/health?probe=1"), true);
  assert.equal(isExcludedMetricsPath("/metrics"), true);
  assert.equal(isExcludedMetricsPath("/metrics/"), true);
  assert.equal(isExcludedMetricsPath("/api/health"), true);
  assert.equal(isExcludedMetricsPath("/api/metrics"), true);
  assert.equal(isExcludedMetricsPath("/diary"), false);
  assert.equal(isExcludedMetricsPath("/health-report"), false);
});

test("uses the fastify route pattern instead of raw request paths", () => {
  assert.equal(
    resolveRouteLabel({ routeOptions: { url: "/diary/:id" } }),
    "/diary/:id",
  );
  assert.equal(
    resolveRouteLabel({ routeOptions: { url: "/food/:id/" } }),
    "/food/:id",
  );
  assert.equal(
    resolveRouteLabel({
      routeOptions: { url: "/*" },
      originalUrl: "/unknown/abc",
    }),
    "unmatched",
  );
  assert.equal(resolveRouteLabel({ url: "/unknown/abc" }), "unmatched");
  assert.equal(resolveRouteLabel({ url: "/api/docs" }), "/api/docs");
  assert.equal(
    resolveRouteLabel({ url: "/api/docs/swagger-ui.css" }),
    "/api/docs",
  );
});

test("records request count and duration with method, route and status labels", async () => {
  recordHttpRequest({
    method: "GET",
    route: "/metrics-test",
    status: 200,
    durationSeconds: 0.25,
  });
  const output = await metricsRegistry.metrics();
  assert.match(
    output,
    /http_requests_total{method="GET",route="\/metrics-test",status="200"} 1/,
  );
  assert.match(
    output,
    /http_request_duration_seconds_count{method="GET",route="\/metrics-test",status="200"} 1/,
  );
  assert.match(output, /# TYPE http_requests_total counter/);
  assert.match(output, /# TYPE http_request_duration_seconds histogram/);
});

test("fastify hook aggregates dynamic routes and skips health checks", async () => {
  const fastify = Fastify();
  const metricsService = new MetricsService({
    httpAdapter: { getInstance: () => fastify },
  });
  metricsService.onModuleInit();
  fastify.get("/hook-test/items/:id", async (request) => ({
    id: request.params.id,
  }));
  await fastify.ready();

  await fastify.inject({ method: "GET", url: "/hook-test/items/abc?x=1" });
  await fastify.inject({ method: "GET", url: "/hook-test/items/def" });
  await fastify.inject({ method: "GET", url: "/hook-test/missing" });
  await fastify.inject({ method: "GET", url: "/health" });
  await fastify.inject({ method: "GET", url: "/metrics" });

  const output = await metricsRegistry.metrics();
  assert.match(
    output,
    /http_requests_total{method="GET",route="\/hook-test\/items\/:id",status="200"} 2/,
  );
  assert.match(
    output,
    /http_requests_total{method="GET",route="unmatched",status="404"} 1/,
  );
  assert.doesNotMatch(output, /route="\/hook-test\/missing"/);
  assert.doesNotMatch(output, /route="\/health"/);
  assert.doesNotMatch(output, /route="\/metrics"/);
  await fastify.close();
});

test("nest module serves /metrics and counts other requests through the adapter host", async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [MetricsModule],
  }).compile();
  const app = moduleRef.createNestApplication(new FastifyAdapter());
  await app.init();
  const fastify = app.getHttpAdapter().getInstance();
  await fastify.ready();

  const unmatchedCounter = (output) =>
    Number(
      (
        output.match(
          /http_requests_total{method="GET",route="unmatched",status="404"} (\d+)/,
        ) || [null, "0"]
      )[1],
    );
  const before = unmatchedCounter(await metricsRegistry.metrics());

  const notFound = await app.inject({ method: "GET", url: "/nest-missing" });
  assert.equal(notFound.statusCode, 404);
  const scrape = await app.inject({ method: "GET", url: "/metrics" });
  assert.equal(scrape.statusCode, 200);
  assert.match(scrape.headers["content-type"], /text\/plain/);
  assert.match(scrape.body, /# TYPE http_requests_total counter/);
  assert.equal(unmatchedCounter(scrape.body), before + 1);
  assert.doesNotMatch(scrape.body, /route="\/metrics"/);
  await app.close();
});
