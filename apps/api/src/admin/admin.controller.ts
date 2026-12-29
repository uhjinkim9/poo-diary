import {Controller, Get, Header, Query, Req, UseGuards} from "@nestjs/common";
import type {FastifyRequest} from "fastify";
import {AdminGuard} from "./admin.guard";
import {
  parseAccessCursor,
  parseActiveMinutes,
  parseActivityDate,
  parseAdminDays,
  parseAfterCursor,
} from "./admin-query";
import {AdminService} from "./admin.service";

/**
 * 푸 다이어리 관리자 콘솔 API.
 * 기존 Curation Space(/monitoring/v1)는 호환을 위해 유지하고, 이 경로는
 * Keycloak 관리자(mercury-admin)의 앱 세션으로만 접근한다.
 */
@Controller("admin")
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get("me")
  @Header("Cache-Control", "no-store")
  me(@Req() request: FastifyRequest) {
    return {admin: true, ...request.adminPrincipal};
  }

  /** 최근 N일(KST) 사용자 활성도(전체 통합 계정·활성 사용자·일별 신규/활성). */
  @Get("metrics/activity")
  @Header("Cache-Control", "no-store")
  activity(@Query("days") days?: string) {
    return this.admin.activity(parseAdminDays(days, {max: 90}));
  }

  /**
   * 가입한 통합 계정 목록.
   * date(YYYY-MM-DD, KST)를 주면 그날 활성으로 집계된 계정만 반환한다.
   */
  @Get("metrics/accounts")
  @Header("Cache-Control", "no-store")
  accounts(@Query("after") after?: string, @Query("date") date?: string) {
    return this.admin.accounts(
      parseAfterCursor(after, 255),
      parseActivityDate(date),
    );
  }

  /** 최근 접속 기록(로그인·앱 진입). */
  @Get("metrics/access")
  @Header("Cache-Control", "no-store")
  accessLogs(@Query("after") after?: string) {
    return this.admin.accessLogs(parseAccessCursor(after));
  }

  /** N일 이상 미접속 계정과 푸 다이어리 휴면 상태. */
  @Get("metrics/inactive")
  @Header("Cache-Control", "no-store")
  inactive(@Query("days") days?: string, @Query("after") after?: string) {
    return this.admin.inactiveAccounts(
      parseAdminDays(days, {max: 3650}),
      parseAfterCursor(after, 512),
    );
  }

  /** Mercury Identity의 최근 활동 집계(앱별·시간대). */
  @Get("presence/summary")
  @Header("Cache-Control", "no-store")
  presence(
    @Req() request: FastifyRequest,
    @Query("activeWithinMinutes") minutes?: string,
  ) {
    return this.admin.presenceSummary(
      request.adminAccessToken!,
      parseActiveMinutes(minutes),
    );
  }
}
