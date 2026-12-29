import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type {FastifyReply, FastifyRequest} from "fastify";
import {AuthService} from "./auth.service";
import {ReportPresenceDto} from "./dto/report-presence.dto";
import {AuthGuard} from "./auth.guard";
import {DormantAccountException} from "./dormant-account.exception";

@Controller("auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private readonly authService: AuthService) {}

  private redirect(reply: FastifyReply, location: string, cookies: string[]) {
    reply.header("set-cookie", cookies);
    return reply.code(302).redirect(location);
  }

  @Get("status")
  status(
    @Req() request: FastifyRequest,
    @Res({passthrough: true}) reply: FastifyReply,
  ) {
    reply.header("cache-control", "no-store");
    return this.authService.status(request);
  }

  @Post("presence")
  @HttpCode(204)
  reportPresence(
    @Req() request: FastifyRequest,
    @Body() body: ReportPresenceDto,
  ) {
    return this.authService.reportPresence(request, body.timeZone);
  }

  @Get(["login", "oidc/login"])
  async login(
    @Res() reply: FastifyReply,
    @Query("returnTo") returnTo?: string,
    @Query("silent") silent?: string,
    @Query("prompt") prompt?: string,
  ) {
    const result = await this.authService.beginLogin(
      returnTo,
      silent === "1",
      "login",
      prompt === "login",
    );
    return this.redirect(reply, result.location, result.cookies);
  }

  @Get("dormant/reactivate")
  async reactivateDormant(
    @Res() reply: FastifyReply,
    @Query("returnTo") returnTo?: string,
  ) {
    const result = await this.authService.beginDormantReactivation(returnTo);
    return this.redirect(reply, result.location, result.cookies);
  }

  @Get("callback/keycloak")
  async callback(
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
    @Query("code") code?: string,
    @Query("state") state?: string,
    @Query("error") error?: string,
  ) {
    if (error || !code || !state) {
      this.logger.warn(
        `OIDC callback rejected by provider: ${error ?? "missing_code_or_state"}`,
      );
      const names = this.authService.cookieNames;
      reply.header("set-cookie", [
        this.authService.clearCookie(names.transaction),
      ]);
      return reply
        .code(302)
        .redirect(
          `/profile?oidc_error=${encodeURIComponent(error ?? "callback_failed")}`,
        );
    }
    try {
      const result = await this.authService.completeLogin(request, code, state);
      return this.redirect(reply, result.location, result.cookies);
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "Unknown callback error";
      const stack = caught instanceof Error ? caught.stack : undefined;
      this.logger.error(`OIDC callback failed: ${message}`, stack);
      const names = this.authService.cookieNames;
      if (caught instanceof DormantAccountException) {
        reply.header("set-cookie", [
          this.authService.clearCookie(names.transaction),
          this.authService.clearCookie(names.session),
          this.authService.dormantCookie(),
        ]);
        return reply.code(302).redirect("/profile?dormant=1");
      }
      reply.header(
        "set-cookie",
        this.authService.clearCookie(names.transaction),
      );
      return reply.code(302).redirect("/profile?oidc_error=callback_failed");
    }
  }

  @Post("refresh")
  refresh(@Req() request: FastifyRequest) {
    return this.authService.currentUser(request);
  }

  @Post("access")
  @UseGuards(AuthGuard)
  recordAppAccess(@Req() request: FastifyRequest) {
    return this.authService.recordAppAccess(request.authPrincipal!);
  }

  @Post("logout")
  async logout(@Req() request: FastifyRequest, @Res() reply: FastifyReply) {
    const result = await this.authService.logout(request);
    return this.redirect(reply, result.location, result.cookies);
  }
}
