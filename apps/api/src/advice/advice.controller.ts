import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type {FastifyRequest} from "fastify";
import {AuthGuard} from "../auth/auth.guard";
import {AiAdviceService} from "./ai-advice.service";
import {AdviceQuestionService} from "./advice-question.service";
import type {AskAdviceQuestionRequest} from "@poo-diary/shared";

@Controller("advice")
@UseGuards(AuthGuard)
export class AdviceController {
  constructor(
    private readonly advice: AiAdviceService,
    private readonly questions: AdviceQuestionService,
  ) {}

  @Get("today")
  @Header("Cache-Control", "no-store")
  today(@Req() request: FastifyRequest) {
    return this.advice.today(this.userId(request));
  }

  @Post("today/generate")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  generate(
    @Req() request: FastifyRequest,
    @Query("refresh") refresh?: string,
  ) {
    return this.advice.generateToday(this.userId(request), {
      refresh: refresh === "1" || refresh === "true",
    });
  }

  @Get("questions/today")
  @Header("Cache-Control", "no-store")
  todayQuestions(@Req() request: FastifyRequest) {
    return this.questions.today(this.userId(request));
  }

  @Post("questions")
  @Header("Cache-Control", "no-store")
  askQuestion(
    @Req() request: FastifyRequest,
    @Body() body?: AskAdviceQuestionRequest,
  ) {
    return this.questions.ask(this.userId(request), body?.question);
  }

  @Post("questions/today/reset")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  resetQuestions(@Req() request: FastifyRequest) {
    return this.questions.reset(this.userId(request));
  }

  private userId(request: FastifyRequest) {
    if (request.authPrincipal?.kind !== "mercury")
      throw new UnauthorizedException();
    return request.authPrincipal.mercuryUserId;
  }
}
