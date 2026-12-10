import { Controller, Headers, Post, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { timingSafeEqual } from "crypto";
import { DormancyService } from "./dormancy.service";

/** Helm CronJob 전용 내부 endpoint. 외부 Ingress로 노출하지 않는다. */
@Controller("internal/dormancy")
export class DormancyInternalController {
  constructor(
    private readonly config: ConfigService,
    private readonly dormancy: DormancyService,
  ) {}

  @Post("run")
  run(@Headers("x-internal-cron-token") supplied?: string) {
    const expected = this.config.get<string>("INTERNAL_CRON_TOKEN");
    if (
      !expected ||
      !supplied ||
      expected.length !== supplied.length ||
      !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))
    ) {
      throw new UnauthorizedException();
    }
    return this.dormancy.run();
  }
}
