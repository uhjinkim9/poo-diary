import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type {FastifyRequest} from "fastify";
import {AuthGuard} from "../auth/auth.guard";
import {parseRecordDateRange} from "../common/record-date-range";
import {CreateFoodEntryDto} from "./dto/create-food-entry.dto";
import {UpdateFoodEntryDto} from "./dto/update-food-entry.dto";
import {UpdateFoodGroupDto} from "./dto/update-food-group.dto";
import {FoodService} from "./food.service";
@UseGuards(AuthGuard)
@Controller("food")
export class FoodController {
  constructor(private readonly food: FoodService) {}
  @Get() all(@Req() req: FastifyRequest, @Query("from") from?: string, @Query("to") to?: string) {
    return this.food.all(req.authPrincipal!, parseRecordDateRange(from, to));
  }
  @Get("suggestions") suggestions(
    @Req() req: FastifyRequest,
    @Query("q") q = "",
  ) {
    return this.food.suggestions(req.authPrincipal!, q);
  }
  @Get("group/:id") group(@Req() req: FastifyRequest, @Param("id") id: string) {
    return this.food.group(req.authPrincipal!, id);
  }
  @Get(":id") one(@Req() req: FastifyRequest, @Param("id") id: string) {
    return this.food.one(req.authPrincipal!, id);
  }
  @Post() create(@Req() req: FastifyRequest, @Body() dto: CreateFoodEntryDto) {
    return this.food.create(req.authPrincipal!, dto);
  }
  @Patch("group/:id") updateGroup(
    @Req() req: FastifyRequest,
    @Param("id") id: string,
    @Body() dto: UpdateFoodGroupDto,
  ) {
    return this.food.updateGroup(req.authPrincipal!, id, dto);
  }
  @Patch(":id") update(
    @Req() req: FastifyRequest,
    @Param("id") id: string,
    @Body() dto: UpdateFoodEntryDto,
  ) {
    return this.food.update(req.authPrincipal!, id, dto);
  }
  @Delete("group/:id") @HttpCode(HttpStatus.NO_CONTENT) removeGroup(
    @Req() req: FastifyRequest,
    @Param("id") id: string,
  ) {
    return this.food.removeGroup(req.authPrincipal!, id);
  }
  @Delete(":id") @HttpCode(HttpStatus.NO_CONTENT) remove(
    @Req() req: FastifyRequest,
    @Param("id") id: string,
  ) {
    return this.food.remove(req.authPrincipal!, id);
  }
}
