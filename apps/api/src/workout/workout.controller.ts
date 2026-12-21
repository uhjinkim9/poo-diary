import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {ApiTags} from "@nestjs/swagger";
import type {FastifyRequest} from "fastify";
import {AuthGuard} from "../auth/auth.guard";
import {parseRecordDateRange} from "../common/record-date-range";
import {SaveWorkoutDayDto} from "./dto/save-workout-day.dto";
import {WorkoutService} from "./workout.service";
@ApiTags("workouts")
@UseGuards(AuthGuard)
@Controller("workouts")
export class WorkoutController {
  constructor(private readonly workouts: WorkoutService) {}
  @Get() all(@Req() request: FastifyRequest, @Query("from") from?: string, @Query("to") to?: string) {
    return this.workouts.all(request.authPrincipal!, parseRecordDateRange(from, to));
  }
  @Get("day/:date") day(
    @Req() request: FastifyRequest,
    @Param("date") date: string,
  ) {
    return this.workouts.day(request.authPrincipal!, date);
  }
  @Put("day/:date") save(
    @Req() request: FastifyRequest,
    @Param("date") date: string,
    @Body() dto: SaveWorkoutDayDto,
  ) {
    return this.workouts.saveDay(request.authPrincipal!, date, dto);
  }
  @Delete("day/:date") remove(
    @Req() request: FastifyRequest,
    @Param("date") date: string,
  ) {
    return this.workouts.deleteDay(request.authPrincipal!, date);
  }
}
