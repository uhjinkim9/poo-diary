import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {InjectRepository} from "@nestjs/typeorm";
import type {
  CreateMenstrualCycleDto,
  FinishMenstrualCycleDto,
  MenstrualCycle,
  UpdateMenstrualCycleDto,
} from "@poo-diary/shared";
import {FindOptionsWhere, IsNull, Not, Repository} from "typeorm";
import type {AuthPrincipal} from "../auth/auth.types";
import {MenstrualCycleEntity} from "./menstrual-cycle.entity";
import {ReminderService} from "../reminders/reminder.service";

@Injectable()
export class CycleService {
  constructor(
    @InjectRepository(MenstrualCycleEntity)
    private readonly repo: Repository<MenstrualCycleEntity>,
    private readonly reminders: ReminderService,
  ) {}

  private ownerWhere(
    principal: AuthPrincipal,
  ): FindOptionsWhere<MenstrualCycleEntity> {
    return principal.kind === "mercury"
      ? {mercuryUserId: principal.mercuryUserId}
      : {userId: principal.legacyDeviceUserId, mercuryUserId: IsNull()};
  }

  private assertDate(value: string): void {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    ) {
      throw new BadRequestException("날짜는 YYYY-MM-DD 형식이어야 합니다.");
    }
  }

  private toDto(cycle: MenstrualCycleEntity): MenstrualCycle {
    return {
      id: cycle.id,
      startedAt: cycle.startedAt,
      endedAt: cycle.endedAt,
      createdAt: cycle.createdAt.toISOString(),
      updatedAt: cycle.updatedAt.toISOString(),
    };
  }

  async findAll(principal: AuthPrincipal): Promise<MenstrualCycle[]> {
    const cycles = await this.repo.find({
      where: this.ownerWhere(principal),
      order: {startedAt: "DESC"},
    });
    return cycles.map((cycle) => this.toDto(cycle));
  }

  async create(
    principal: AuthPrincipal,
    dto: CreateMenstrualCycleDto,
  ): Promise<MenstrualCycle> {
    this.assertDate(dto.startedAt);
    const openCycle = await this.repo.findOne({
      where: {...this.ownerWhere(principal), endedAt: IsNull()},
      order: {startedAt: "DESC"},
    });
    if (openCycle) {
      throw new ConflictException("진행 중인 월경 기록을 먼저 종료해 주세요.");
    }
    const existing = await this.repo.findOne({
      where: {...this.ownerWhere(principal), startedAt: dto.startedAt},
    });
    if (existing) return this.toDto(existing);
    const saved = await this.repo.save(
      this.repo.create({
        userId:
          principal.kind === "legacy" ? principal.legacyDeviceUserId : null,
        mercuryUserId:
          principal.kind === "mercury" ? principal.mercuryUserId : null,
        startedAt: dto.startedAt,
        endedAt: null,
      }),
    );
    const result = this.toDto(saved);
    await this.reminders.notifyMenstrualStarted(principal, result.startedAt);
    return result;
  }

  async finish(
    principal: AuthPrincipal,
    id: string,
    dto: FinishMenstrualCycleDto,
  ): Promise<MenstrualCycle> {
    this.assertDate(dto.endedAt);
    const cycle = await this.repo.findOne({
      where: {id, ...this.ownerWhere(principal)},
    });
    if (!cycle) throw new NotFoundException("월경 기록을 찾을 수 없습니다.");
    if (dto.endedAt < cycle.startedAt) {
      throw new BadRequestException("종료일은 시작일보다 빠를 수 없습니다.");
    }
    const wasOpen = cycle.endedAt === null;
    cycle.endedAt = dto.endedAt;
    const saved = await this.repo.save(cycle);
    if (wasOpen) {
      await this.reminders.notifyMenstrualEnded(
        principal,
        saved.id,
        saved.startedAt,
        saved.endedAt!,
      );
    }
    return this.toDto(saved);
  }

  async update(
    principal: AuthPrincipal,
    id: string,
    dto: UpdateMenstrualCycleDto,
  ): Promise<MenstrualCycle> {
    const cycle = await this.repo.findOne({
      where: {id, ...this.ownerWhere(principal)},
    });
    if (!cycle) throw new NotFoundException("월경 기록을 찾을 수 없습니다.");
    const startedAt = dto.startedAt ?? cycle.startedAt;
    const endedAt = dto.endedAt === undefined ? cycle.endedAt : dto.endedAt;
    this.assertDate(startedAt);
    if (endedAt !== null) this.assertDate(endedAt);
    if (endedAt !== null && endedAt < startedAt)
      throw new BadRequestException("종료일은 시작일보다 빠를 수 없습니다.");
    const duplicate = await this.repo.findOne({
      where: {...this.ownerWhere(principal), startedAt, id: Not(id)},
    });
    if (duplicate)
      throw new ConflictException("같은 시작일의 월경 기록이 이미 있어요.");
    if (endedAt === null) {
      const open = await this.repo.findOne({
        where: {...this.ownerWhere(principal), endedAt: IsNull(), id: Not(id)},
      });
      if (open)
        throw new ConflictException(
          "진행 중인 월경 기록을 먼저 종료해 주세요.",
        );
    }
    const wasOpen = cycle.endedAt === null;
    cycle.startedAt = startedAt;
    cycle.endedAt = endedAt;
    const saved = await this.repo.save(cycle);
    if (wasOpen && saved.endedAt) {
      await this.reminders.notifyMenstrualEnded(
        principal,
        saved.id,
        saved.startedAt,
        saved.endedAt,
      );
    }
    return this.toDto(saved);
  }

  async remove(principal: AuthPrincipal, id: string): Promise<void> {
    const cycle = await this.repo.findOne({
      where: {id, ...this.ownerWhere(principal)},
    });
    if (!cycle) throw new NotFoundException("월경 기록을 찾을 수 없습니다.");
    await this.repo.remove(cycle);
  }
}
