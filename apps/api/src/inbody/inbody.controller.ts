import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import {InjectRepository} from "@nestjs/typeorm";
import {INBODY_CSV_HEADERS} from "@poo-diary/shared";
import type {InBodyMetric} from "@poo-diary/shared";
import type {FastifyRequest} from "fastify";
import {Repository} from "typeorm";
import {AuthGuard} from "../auth/auth.guard";
import {InBodyBulkDto, InBodyMeasurementDto} from "./inbody.dto";
import {InBodyRecordEntity} from "./inbody.entity";

@UseGuards(AuthGuard)
@Controller("inbody")
export class InBodyController {
  constructor(
    @InjectRepository(InBodyRecordEntity)
    private readonly records: Repository<InBodyRecordEntity>,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: FastifyRequest) {
    const records = await this.records.find({
      where: {userId: this.userId(request)},
      order: {measuredAt: "DESC"},
    });
    return records.map(({userId: _userId, ...record}) => record);
  }

  @Post()
  save(@Req() request: FastifyRequest, @Body() dto: InBodyMeasurementDto) {
    return this.upsert(this.userId(request), [dto]);
  }

  @Post("bulk")
  import(@Req() request: FastifyRequest, @Body() dto: InBodyBulkDto) {
    return this.upsert(this.userId(request), dto.records);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(
    @Req() request: FastifyRequest,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const result = await this.records.delete({
      id,
      userId: this.userId(request),
    });
    if (!result.affected) throw new NotFoundException();
  }

  private userId(request: FastifyRequest) {
    const principal = request.authPrincipal;
    if (principal?.kind !== "mercury") throw new UnauthorizedException();
    return principal.mercuryUserId;
  }

  private async upsert(userId: string, inputs: InBodyMeasurementDto[]) {
    const byTimestamp = new Map<string, Partial<InBodyRecordEntity>>();
    for (const input of inputs) {
      if (!input || typeof input.measuredAt !== "string")
        throw new BadRequestException();
      const measuredAt = new Date(input.measuredAt);
      if (
        !Number.isFinite(measuredAt.getTime()) ||
        measuredAt.getUTCFullYear() < 1
      ) {
        throw new BadRequestException("Invalid measurement timestamp");
      }
      const values: Partial<InBodyRecordEntity> = {};
      for (const key of Object.keys(INBODY_CSV_HEADERS) as InBodyMetric[]) {
        values[key] = input[key] ?? null;
      }
      byTimestamp.set(measuredAt.toISOString(), {
        ...values,
        userId,
        measuredAt,
        device: input.device?.trim() || null,
      });
    }
    // A stable insertion order avoids opposing lock order on overlapping imports.
    const records = [...byTimestamp.keys()]
      .sort()
      .map((key) => byTimestamp.get(key)!);
    await this.records.upsert(records, ["userId", "measuredAt"]);
    return {saved: records.length};
  }
}
