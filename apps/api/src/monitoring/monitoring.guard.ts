import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";
import type {FastifyRequest} from "fastify";
import {timingSafeEqual} from "node:crypto";

/** 기존 Curation Space만 사용하는 집계 API 전용 공유 키 검증. */
@Injectable()
export class MonitoringGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config
      .get<string>("MERCURY_CURATION_MONITORING_API_KEY", "")
      .trim();
    if (!expected) {
      throw new ServiceUnavailableException(
        "모니터링 API 키가 설정되지 않았어요.",
      );
    }

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const header = request.headers["x-mercury-curation-key"];
    const supplied = Array.isArray(header) ? header[0] : header;
    if (
      typeof supplied !== "string" ||
      !this.matches(expected, supplied.trim())
    ) {
      throw new UnauthorizedException("유효한 모니터링 API 키가 필요해요.");
    }
    return true;
  }

  private matches(expected: string, supplied: string): boolean {
    const expectedBytes = Buffer.from(expected);
    const suppliedBytes = Buffer.from(supplied);
    return (
      expectedBytes.length === suppliedBytes.length &&
      timingSafeEqual(expectedBytes, suppliedBytes)
    );
  }
}
