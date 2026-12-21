import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type {FastifyRequest} from "fastify";
import {AuthGuard} from "../auth/auth.guard";
import {AiAdviceService} from "./ai-advice.service";

@Controller("advice")
@UseGuards(AuthGuard)
export class AdviceController {
  constructor(private readonly advice: AiAdviceService) {}

  @Get("today")
  @Header("Cache-Control", "no-store")
  today(@Req() request: FastifyRequest) {
    return this.advice.today(this.userId(request));
  }

  @Post("today/generate")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  generate(@Req() request: FastifyRequest) {
    return this.advice.generateToday(this.userId(request));
  }

  @Delete("today/:id")
  @HttpCode(204)
  @Header("Cache-Control", "no-store")
  reset(@Req() request: FastifyRequest, @Param("id", ParseUUIDPipe) id: string) {
    return this.advice.resetToday(this.userId(request), id);
  }

  private userId(request: FastifyRequest) {
    if (request.authPrincipal?.kind !== "mercury")
      throw new UnauthorizedException();
    return request.authPrincipal.mercuryUserId;
  }
}
