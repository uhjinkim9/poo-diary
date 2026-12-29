import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Query,
  UseGuards,
} from "@nestjs/common";
import {UsageMetricsQueryDto} from "./dto/usage-metrics-query.dto";
import {InactiveAccountsQueryDto} from "./dto/inactive-accounts-query.dto";
import {MonitoringGuard} from "./monitoring.guard";
import {MonitoringService} from "./monitoring.service";

/**
 * Mercury Lab Curation Space 호환용 운영 API.
 * 푸 다이어리 관리자 콘솔은 Keycloak 관리자 세션을 쓰는 /admin API를 사용하며,
 * Curation Space가 내려가기 전까지 이 공유 키 경로는 그대로 유지한다.
 */
@Controller("monitoring/v1")
export class MonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}

  @Get("usage")
  @UseGuards(MonitoringGuard)
  usage(@Query() query: UsageMetricsQueryDto) {
    return this.monitoring.usage(query.days ?? 30, query.to);
  }

  @Get("inactive-accounts")
  @UseGuards(MonitoringGuard)
  @Header("Cache-Control", "no-store")
  inactiveAccounts(@Query() query: InactiveAccountsQueryDto) {
    return this.monitoring.inactiveAccounts(query.days ?? 30, query.after);
  }
  @Get("accounts")
  @UseGuards(MonitoringGuard)
  @Header("Cache-Control", "no-store")
  async accounts(@Query("after") after?: string, @Query("date") date?: string) {
    if (
      after !== undefined &&
      (typeof after !== "string" || after.length > 255)
    ) {
      throw new BadRequestException("Invalid cursor");
    }
    if (
      date !== undefined &&
      (typeof date !== "string" ||
        !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date) ||
        new Date(`${date}T00:00:00.000Z`).toJSON()?.slice(0, 10) !== date)
    ) {
      throw new BadRequestException("Invalid date");
    }
    return this.monitoring.accounts(after, date);
  }

  @Get("access-logs")
  @UseGuards(MonitoringGuard)
  @Header("Cache-Control", "no-store")
  accessLogs(@Query("after") after?: string) {
    if (after === undefined) return this.monitoring.accessLogs();

    const match =
      typeof after === "string"
        ? /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(
            after,
          )
        : null;
    if (!match || match[0] !== after) {
      throw new BadRequestException("Invalid cursor");
    }
    const [, timestamp, id] = match;
    if (
      timestamp.startsWith("0000") ||
      new Date(timestamp).toJSON() !== `${timestamp.slice(0, 23)}Z`
    ) {
      throw new BadRequestException("Invalid cursor");
    }
    return this.monitoring.accessLogs({timestamp, id});
  }
}
