import { BadRequestException, Controller, Get, Header, Query, Req, ServiceUnavailableException, UnauthorizedException, UseGuards } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { UsageMetricsQueryDto } from "./dto/usage-metrics-query.dto";
import { MonitoringGuard } from "./monitoring.guard";
import { MonitoringService } from "./monitoring.service";

/** Mercury Lab Curation Space용 운영 API. */
@Controller("monitoring/v1")
export class MonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}

  @Get("usage")
  @UseGuards(MonitoringGuard)
  usage(@Query() query: UsageMetricsQueryDto) {
    return this.monitoring.usage(query.days ?? 30, query.to);
  }
  @Get("accounts")
  @Header("Cache-Control", "no-store")
  async accounts(
    @Req() request: { headers: Record<string, unknown> },
    @Query("after") after?: string,
    @Query("date") date?: string,
  ) {
    const expected = process.env.MERCURY_CURATION_ACCOUNTS_API_KEY?.trim();
    if (!expected) throw new ServiceUnavailableException();
    const header = request.headers["x-mercury-accounts-key"];
    const supplied = Buffer.from(typeof header === "string" ? header : "");
    const key = Buffer.from(expected);
    if (supplied.length !== key.length || !timingSafeEqual(supplied, key)) {
      throw new UnauthorizedException();
    }
    if (after !== undefined && (typeof after !== "string" || after.length > 255)) {
      throw new BadRequestException("Invalid cursor");
    }
    if (date !== undefined && (
      typeof date !== "string" ||
      !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date) ||
      new Date(`${date}T00:00:00.000Z`).toJSON()?.slice(0, 10) !== date
    )) {
      throw new BadRequestException("Invalid date");
    }
    return this.monitoring.accounts(after, date);
  }
}
