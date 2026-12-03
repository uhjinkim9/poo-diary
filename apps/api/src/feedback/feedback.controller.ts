import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { AuthGuard } from "../auth/auth.guard";
import { CreateFeedbackDto } from "./dto/create-feedback.dto";
import { FeedbackService } from "./feedback.service";

@UseGuards(AuthGuard)
@Controller("feedback")
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Post()
  submit(@Req() request: FastifyRequest, @Body() dto: CreateFeedbackDto) {
    return this.feedback.submit(request.authPrincipal!, dto.message);
  }
}
