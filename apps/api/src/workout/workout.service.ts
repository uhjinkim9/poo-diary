import {BadRequestException, Injectable} from "@nestjs/common";
import {InjectRepository} from "@nestjs/typeorm";
import {FindOptionsWhere, In, IsNull, Repository} from "typeorm";
import type {AuthPrincipal} from "../auth/auth.types";
import {SaveWorkoutDayDto} from "./dto/save-workout-day.dto";
import type {BodyPart, RecordDateRange} from "@poo-diary/shared";
import {workoutDateRange} from "../common/record-date-range";
import {
  CardioRecordEntity,
  ClimbingResultEntity,
  StrengthSetEntity,
  WorkoutSessionEntity,
} from "./workout.entities";

function groupBySession<T extends {sessionId: string}>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(item.sessionId);
    if (group) group.push(item);
    else groups.set(item.sessionId, [item]);
  }
  return groups;
}

@Injectable()
export class WorkoutService {
  constructor(
    @InjectRepository(WorkoutSessionEntity)
    private readonly sessions: Repository<WorkoutSessionEntity>,
    @InjectRepository(StrengthSetEntity)
    private readonly sets: Repository<StrengthSetEntity>,
    @InjectRepository(ClimbingResultEntity)
    private readonly climbs: Repository<ClimbingResultEntity>,
    @InjectRepository(CardioRecordEntity)
    private readonly cardios: Repository<CardioRecordEntity>,
  ) {}
  /** 새 행 저장에 쓰는 실제 컬럼 값이다. */
  private ownerValues(principal: AuthPrincipal) {
    return principal.kind === "mercury"
      ? {userId: null, mercuryUserId: principal.mercuryUserId}
      : {userId: principal.legacyDeviceUserId, mercuryUserId: null};
  }
  /** 기존 행 조회에만 NULL 비교 연산자를 사용한다. */
  private ownerWhere(
    principal: AuthPrincipal,
  ): FindOptionsWhere<WorkoutSessionEntity> {
    return principal.kind === "mercury"
      ? {mercuryUserId: principal.mercuryUserId}
      : {userId: principal.legacyDeviceUserId, mercuryUserId: IsNull()};
  }
  private validateDate(date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
      throw new BadRequestException("날짜는 YYYY-MM-DD 형식이어야 합니다.");
  }
  private async hydrate(rows: WorkoutSessionEntity[]) {
    if (!rows.length) return [];
    const where = {sessionId: In(rows.map((row) => row.id))};
    const [sets, climbs, cardios] = await Promise.all([
      this.sets.find({where, order: {setNumber: "ASC"}}),
      this.climbs.find({where, order: {level: "ASC"}}),
      this.cardios.find({where, order: {position: "ASC"}}),
    ]);
    const setsBySession = groupBySession(sets);
    const climbsBySession = groupBySession(climbs);
    const cardiosBySession = groupBySession(cardios);
    return rows.map((row) => ({
      id: row.id,
      workoutDate: row.workoutDate,
      kind: row.kind,
      bodyParts: row.bodyParts as BodyPart[],
      note: row.note ?? undefined,
      gymName: row.gymName ?? null,
      strengthSets: (setsBySession.get(row.id) ?? [])
        .map((set) => ({
          id: set.id,
          exercise: set.exercise,
          setNumber: set.setNumber,
          weightKg: set.weightKg === null ? null : Number(set.weightKg),
          reps: set.reps,
        })),
      climbingResults: (climbsBySession.get(row.id) ?? [])
        .map((climb) => ({
          id: climb.id,
          level: climb.level,
          successCount: climb.successCount,
        })),
      running:
        row.kind === "running"
          ? {
              distanceKm:
                row.runningDistanceKm === null
                  ? null
                  : Number(row.runningDistanceKm),
              pace: row.runningPace,
              cadence: row.runningCadence,
            }
          : undefined,
      volleyball:
        row.kind === "volleyball"
          ? {
              durationMinutes: row.volleyballDurationMinutes,
              score: row.volleyballScore,
              position: row.volleyballPosition,
            }
          : undefined,
      cardioRecords: (cardiosBySession.get(row.id) ?? [])
        .map((cardio) => ({
          id: cardio.id,
          machine: cardio.machine,
          durationMinutes: cardio.durationMinutes,
          durationSeconds: cardio.durationSeconds,
          calories: cardio.calories,
          speedKmh: cardio.speedKmh === null ? null : Number(cardio.speedKmh),
          inclinePercent:
            cardio.inclinePercent === null
              ? null
              : Number(cardio.inclinePercent),
          distanceKm:
            cardio.distanceKm === null ? null : Number(cardio.distanceKm),
          level: cardio.level,
          cadenceRpm: cardio.cadenceRpm,
          steps: cardio.steps,
        })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }
  async all(principal: AuthPrincipal, range: RecordDateRange = {}) {
    const workoutDate = workoutDateRange(range);
    return this.hydrate(
      await this.sessions.find({
        where: {...this.ownerWhere(principal), ...(workoutDate && {workoutDate})},
        order: {workoutDate: "DESC", createdAt: "ASC"},
      }),
    );
  }
  async day(principal: AuthPrincipal, date: string) {
    this.validateDate(date);
    return this.hydrate(
      await this.sessions.find({
        where: {...this.ownerWhere(principal), workoutDate: date},
        order: {createdAt: "ASC"},
      }),
    );
  }
  async deleteDay(principal: AuthPrincipal, date: string) {
    this.validateDate(date);
    await this.sessions.manager.transaction(async (manager) => {
      const rows = await manager.find(WorkoutSessionEntity, {
        where: {...this.ownerWhere(principal), workoutDate: date},
      });
      const ids = rows.map((row) => row.id);
      if (!ids.length) return;
      await manager.delete(
        StrengthSetEntity,
        ids.map((sessionId) => ({sessionId})),
      );
      await manager.delete(
        ClimbingResultEntity,
        ids.map((sessionId) => ({sessionId})),
      );
      await manager.delete(
        CardioRecordEntity,
        ids.map((sessionId) => ({sessionId})),
      );
      await manager.remove(WorkoutSessionEntity, rows);
    });
    return {deleted: true};
  }
  async saveDay(
    principal: AuthPrincipal,
    date: string,
    dto: SaveWorkoutDayDto,
  ) {
    this.validateDate(date);
    await this.sessions.manager.transaction(async (manager) => {
      const old = await manager.find(WorkoutSessionEntity, {
        where: {...this.ownerWhere(principal), workoutDate: date},
      });
      const ids = old.map((item) => item.id);
      if (ids.length) {
        await manager.delete(
          StrengthSetEntity,
          ids.map((sessionId) => ({sessionId})),
        );
        await manager.delete(
          ClimbingResultEntity,
          ids.map((sessionId) => ({sessionId})),
        );
        await manager.delete(
          CardioRecordEntity,
          ids.map((sessionId) => ({sessionId})),
        );
        await manager.remove(WorkoutSessionEntity, old);
      }
      for (const draft of dto.sessions) {
        const volleyball = draft.kind === "volleyball" ? draft.volleyball : undefined;
        const session = await manager.save(
          WorkoutSessionEntity,
          manager.create(WorkoutSessionEntity, {
            ...this.ownerValues(principal),
            workoutDate: date,
            kind: draft.kind as WorkoutSessionEntity["kind"],
            bodyParts: draft.bodyParts ?? [],
            note: draft.note?.trim() || null,
            gymName:
              draft.kind === "climbing" ? draft.gymName?.trim() || null : null,
            runningDistanceKm:
              draft.running?.distanceKm === null ||
              draft.running?.distanceKm === undefined
                ? null
                : String(draft.running.distanceKm),
            runningPace: draft.running?.pace?.trim() || null,
            runningCadence: draft.running?.cadence ?? null,
            volleyballDurationMinutes: volleyball?.durationMinutes ?? null,
            volleyballScore: volleyball?.score?.trim() || null,
            volleyballPosition: volleyball?.position?.trim() || null,
          }),
        );
        if (draft.kind === "strength")
          for (const [index, set] of (draft.strengthSets ?? []).entries())
            await manager.save(
              StrengthSetEntity,
              manager.create(StrengthSetEntity, {
                sessionId: session.id,
                exercise: set.exercise.trim(),
                setNumber: index + 1,
                weightKg:
                  set.weightKg === null || set.weightKg === undefined
                    ? null
                    : String(set.weightKg),
                reps: set.reps,
              }),
            );
        if (draft.kind === "climbing")
          for (const climb of (draft.climbingResults ?? []).filter(
            (item) => item.successCount > 0,
          ))
            await manager.save(
              ClimbingResultEntity,
              manager.create(ClimbingResultEntity, {
                sessionId: session.id,
                level: climb.level,
                successCount: climb.successCount,
              }),
            );
        if (draft.kind === "cardio")
          for (const [index, cardio] of (draft.cardioRecords ?? []).entries())
            await manager.save(
              CardioRecordEntity,
              manager.create(CardioRecordEntity, {
                sessionId: session.id,
                position: index,
                machine: cardio.machine as CardioRecordEntity["machine"],
                durationMinutes: cardio.durationMinutes ?? null,
                durationSeconds: cardio.durationSeconds ?? null,
                calories: cardio.calories ?? null,
                speedKmh:
                  cardio.speedKmh === null || cardio.speedKmh === undefined
                    ? null
                    : String(cardio.speedKmh),
                inclinePercent:
                  cardio.inclinePercent === null ||
                  cardio.inclinePercent === undefined
                    ? null
                    : String(cardio.inclinePercent),
                distanceKm:
                  cardio.distanceKm === null || cardio.distanceKm === undefined
                    ? null
                    : String(cardio.distanceKm),
                level: cardio.level ?? null,
                cadenceRpm: cardio.cadenceRpm ?? null,
                steps: cardio.steps ?? null,
              }),
            );
      }
    });
    return this.day(principal, date);
  }
}
