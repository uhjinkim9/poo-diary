import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { AuthGuard } from "../auth/auth.guard";
import { HideSuggestionDto } from "./dto/hide-suggestion.dto";
import { SuggestionsService } from "./suggestions.service";

/** 자동완성 후보 숨김. 기록 삭제와는 무관하다. */
@ApiTags("suggestions")
@UseGuards(AuthGuard)
@Controller("suggestions")
export class SuggestionsController {
  constructor(private readonly suggestions: SuggestionsService) {}

  @Get()
  hidden(@Req() request: FastifyRequest) {
    return this.suggestions.hidden(request.authPrincipal!);
  }

  @Post("hide")
  @HttpCode(HttpStatus.NO_CONTENT)
  hide(@Req() request: FastifyRequest, @Body() dto: HideSuggestionDto) {
    return this.suggestions.hide(request.authPrincipal!, dto.scope, dto.label);
  }

  @Delete("hide")
  @HttpCode(HttpStatus.NO_CONTENT)
  restore(@Req() request: FastifyRequest, @Body() dto: HideSuggestionDto) {
    return this.suggestions.restore(
      request.authPrincipal!,
      dto.scope,
      dto.label,
    );
  }
}
