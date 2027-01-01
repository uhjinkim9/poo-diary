import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import {ApiTags} from "@nestjs/swagger";
import type {FastifyRequest} from "fastify";
import {AuthGuard} from "../auth/auth.guard";
import {DismissNoticeDto} from "./dto/dismiss-notice.dto";
import {NoticesService} from "./notices.service";

/**
 * 홈(/) 팝업 공지 조회·닫기.
 * 공지는 홈 진입 시에만 조회하며 로그인한 사용자 기준으로 내려준다.
 * 브라우저에서는 Next.js rewrites를 거쳐 `/api/notices/...`로 호출한다.
 */
@ApiTags("notices")
@UseGuards(AuthGuard)
@Controller("notices")
export class NoticesController {
  constructor(private readonly notices: NoticesService) {}

  /** 지금 이 사용자에게 보여줄 수 있는 공지를 우선순위 순으로 돌려준다. */
  @Get("active")
  @Header("Cache-Control", "no-store")
  async active(@Req() request: FastifyRequest) {
    return {notices: await this.notices.listActive(this.userId(request))};
  }

  /** 닫기(일회용 공지는 영구) · 하루 동안 보지 않기 · 일주일 동안 보지 않기. */
  @Post(":id/dismiss")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  dismiss(
    @Req() request: FastifyRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: DismissNoticeDto,
  ) {
    return this.notices.dismiss(this.userId(request), id, dto.mode);
  }

  private userId(request: FastifyRequest) {
    const principal = request.authPrincipal;
    if (!principal) throw new UnauthorizedException();
    return principal.mercuryUserId;
  }
}
