import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Patch,
  Req,
  Res,
} from "@nestjs/common";
import type {FastifyReply, FastifyRequest} from "fastify";
import {AuthService} from "./auth.service";
import {UpdateProfileDto} from "./dto/update-profile.dto";

@Controller("users")
export class UsersController {
  constructor(private readonly authService: AuthService) {}

  @Get("me")
  @Header("Cache-Control", "no-store")
  me(@Req() request: FastifyRequest) {
    return this.authService.currentUser(request);
  }

  @Patch("me")
  @Header("Cache-Control", "no-store")
  updateProfile(@Req() request: FastifyRequest, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(request, dto);
  }

  /**
   * 푸 다이어리 앱 계정과 모든 기록을 삭제한다. 통합계정(Keycloak)은 유지된다.
   * 삭제 직후 앱 세션 쿠키를 만료시켜 로그아웃 상태로 만든다.
   */
  @Delete("me")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async deleteAccount(
    @Req() request: FastifyRequest,
    @Res({passthrough: true}) reply: FastifyReply,
  ) {
    const result = await this.authService.deleteAccount(request);
    reply.header("set-cookie", result.cookies);
    return {deleted: true};
  }
}
