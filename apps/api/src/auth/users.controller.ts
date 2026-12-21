import { Body, Controller, Get, Header, Patch, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { AuthService } from "./auth.service";
import { UpdateProfileDto } from "./dto/update-profile.dto";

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
    return this.authService.updateGoalMode(request, dto.goalMode);
  }
}
