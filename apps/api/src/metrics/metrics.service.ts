import { Injectable, OnModuleInit } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import type { FastifyInstance } from "fastify";
import {
  isExcludedMetricsPath,
  recordHttpRequest,
  resolveRouteLabel,
  type MetricsRequestLike,
} from "./metrics";

interface MetricsReplyLike {
  statusCode: number;
  elapsedTime?: number;
}

/**
 * Fastify onResponse 훅으로 모든 요청을 집계한다.
 * 라우트 패턴(request.routeOptions.url)이 확정된 뒤 실행되므로
 * /diary/:id 같은 동적 경로도 하나의 route 라벨로 합쳐진다.
 */
@Injectable()
export class MetricsService implements OnModuleInit {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  onModuleInit(): void {
    const fastify =
      this.adapterHost.httpAdapter?.getInstance<FastifyInstance>();
    if (typeof fastify?.addHook !== "function") return;

    fastify.addHook("onResponse", (request, reply, done) => {
      this.handleResponse(request, reply);
      done();
    });
  }

  handleResponse(request: MetricsRequestLike, reply: MetricsReplyLike): void {
    const url = request.originalUrl ?? request.url ?? "";
    if (isExcludedMetricsPath(url)) return;

    const elapsedMs =
      typeof reply.elapsedTime === "number" && Number.isFinite(reply.elapsedTime)
        ? reply.elapsedTime
        : 0;
    recordHttpRequest({
      method: request.method ?? "UNKNOWN",
      route: resolveRouteLabel(request),
      status: reply.statusCode,
      durationSeconds: Math.max(0, elapsedMs) / 1000,
    });
  }
}
