import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { UsageMetricsQueryDto } from "./dto/usage-metrics-query.dto";
import { MonitoringGuard } from "./monitoring.guard";
import { MonitoringService } from "./monitoring.service";

/** Mercury Lab Curation Space용 비식별 운영 지표 API. */
@UseGuards(MonitoringGuard)
@Controller("monitoring/v1")
export class MonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}

  @Get("usage")
  usage(@Query() query: UsageMetricsQueryDto) {
    return this.monitoring.usage(query.days ?? 30, query.to);
  }
}
