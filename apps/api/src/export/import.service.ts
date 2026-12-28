import {Injectable, NotFoundException} from "@nestjs/common";
import type {
  ExportImportDomain,
  ExportImportDomainResult,
  ExportImportResult,
} from "@poo-diary/shared";
import {DataSource, EntityManager} from "typeorm";
import {MercuryUserEntity} from "../auth/auth.entities";
import {MenstrualCycleEntity} from "../cycle/menstrual-cycle.entity";
import {DailyBowelStatusEntity} from "../diary/daily-bowel-status.entity";
import {DiaryEntryEntity} from "../diary/diary.entity";
import {FoodEntryEntity} from "../food/food.entity";
import {InBodyRecordEntity} from "../inbody/inbody.entity";
import {
  CardioRecordEntity,
  ClimbingResultEntity,
  StrengthSetEntity,
  WorkoutSessionEntity,
} from "../workout/workout.entities";
import {
  parseExportImportPayload,
  type ImportWorkoutSession,
} from "./import-payload";

/** 내보내기 파일의 기록을 기존 기록과 겹치지 않는 것만 새로 저장한다. */

function timestampKey(value: Date | string): string {
  return new Date(value).toISOString();
}

function foodKey(
  recordedAt: Date | string,
  menu: string,
  tags: readonly string[],
): string {
  return [
    timestampKey(recordedAt),
    menu,
    [...tags].map(String).sort().join(","),
  ].join("|");
}

function workoutKey(session: {
  workoutDate: string;
  kind: string;
  gymName: string | null;
}): string {
  return [
    session.workoutDate,
    session.kind,
    (session.gymName ?? "").trim(),
  ].join("|");
}

function emptyResults(): Record<ExportImportDomain, ExportImportDomainResult> {
  return {
    diaryEntries: {added: 0, skipped: 0},
    dailyBowelStatuses: {added: 0, skipped: 0},
    foodEntries: {added: 0, skipped: 0},
    workoutSessions: {added: 0, skipped: 0},
    inBodyRecords: {added: 0, skipped: 0},
    menstrualCycles: {added: 0, skipped: 0},
  };
}

@Injectable()
export class ImportService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * 로그인한 사용자의 계정에 내보내기 JSON의 기록을 가져온다.
   * 형식이 잘못되면 아무것도 저장하지 않고 400을 던지고,
   * 모든 저장은 하나의 트랜잭션 안에서 처리한다.
   */
  async importUser(
    userId: string,
    rawPayload: unknown,
  ): Promise<ExportImportResult> {
    const payload = parseExportImportPayload(rawPayload);
    const results = emptyResults();

    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(MercuryUserEntity, {
        where: {id: userId},
        select: {id: true, cycleEnabled: true},
      });
      if (!user) throw new NotFoundException("사용자 정보를 찾을 수 없어요.");

      await this.importDiaryEntries(manager, userId, payload, results);
      await this.importDailyBowelStatuses(manager, userId, payload, results);
      await this.importFoodEntries(manager, userId, payload, results);
      await this.importWorkoutSessions(manager, userId, payload, results);
      await this.importInBodyRecords(manager, userId, payload, results);
      await this.importMenstrualCycles(
        manager,
        userId,
        payload,
        results,
        user.cycleEnabled === true,
      );
    });

    const summary = Object.values(results).reduce(
      (total, domain) => ({
        added: total.added + domain.added,
        skipped: total.skipped + domain.skipped,
      }),
      {added: 0, skipped: 0},
    );

    return {
      formatVersion: payload.formatVersion,
      importedAt: new Date().toISOString(),
      summary,
      results,
    };
  }

  private async importDiaryEntries(
    manager: EntityManager,
    userId: string,
    payload: ReturnType<typeof parseExportImportPayload>,
    results: Record<ExportImportDomain, ExportImportDomainResult>,
  ) {
    if (!payload.diaryEntries.length) return;
    const existing = await manager.find(DiaryEntryEntity, {
      where: {mercuryUserId: userId},
      select: {recordedAt: true},
    });
    const keys = new Set(
      existing.map((row) => timestampKey(row.recordedAt)),
    );
    const rows: DiaryEntryEntity[] = [];
    for (const entry of payload.diaryEntries) {
      const key = timestampKey(entry.recordedAt);
      if (keys.has(key)) {
        results.diaryEntries.skipped += 1;
        continue;
      }
      keys.add(key);
      rows.push(
        manager.create(DiaryEntryEntity, {
          userId: null,
          mercuryUserId: userId,
          ...entry,
        }),
      );
    }
    if (rows.length) await manager.save(DiaryEntryEntity, rows);
    results.diaryEntries.added = rows.length;
  }

  private async importDailyBowelStatuses(
    manager: EntityManager,
    userId: string,
    payload: ReturnType<typeof parseExportImportPayload>,
    results: Record<ExportImportDomain, ExportImportDomainResult>,
  ) {
    if (!payload.dailyBowelStatuses.length) return;
    const existing = await manager.find(DailyBowelStatusEntity, {
      where: {mercuryUserId: userId},
      select: {statusDate: true},
    });
    const keys = new Set(existing.map((row) => row.statusDate));
    const rows: DailyBowelStatusEntity[] = [];
    for (const status of payload.dailyBowelStatuses) {
      if (keys.has(status.statusDate)) {
        results.dailyBowelStatuses.skipped += 1;
        continue;
      }
      keys.add(status.statusDate);
      rows.push(
        manager.create(DailyBowelStatusEntity, {
          userId: null,
          mercuryUserId: userId,
          statusDate: status.statusDate,
          noBowelMovement: status.noBowelMovement,
        }),
      );
    }
    if (rows.length) await manager.save(DailyBowelStatusEntity, rows);
    results.dailyBowelStatuses.added = rows.length;
  }

  private async importFoodEntries(
    manager: EntityManager,
    userId: string,
    payload: ReturnType<typeof parseExportImportPayload>,
    results: Record<ExportImportDomain, ExportImportDomainResult>,
  ) {
    if (!payload.foodEntries.length) return;
    const existing = await manager.find(FoodEntryEntity, {
      where: {mercuryUserId: userId},
      select: {recordedAt: true, menu: true, tags: true},
    });
    const keys = new Set(
      existing.map((row) => foodKey(row.recordedAt, row.menu, row.tags ?? [])),
    );
    const rows: FoodEntryEntity[] = [];
    for (const entry of payload.foodEntries) {
      const key = foodKey(entry.recordedAt, entry.menu, entry.tags);
      if (keys.has(key)) {
        results.foodEntries.skipped += 1;
        continue;
      }
      keys.add(key);
      rows.push(
        manager.create(FoodEntryEntity, {
          userId: null,
          mercuryUserId: userId,
          mealGroupId: entry.mealGroupId,
          menu: entry.menu,
          tags: entry.tags,
          recordedAt: entry.recordedAt,
        }),
      );
    }
    if (rows.length) await manager.save(FoodEntryEntity, rows);
    results.foodEntries.added = rows.length;
  }

  private async importWorkoutSessions(
    manager: EntityManager,
    userId: string,
    payload: ReturnType<typeof parseExportImportPayload>,
    results: Record<ExportImportDomain, ExportImportDomainResult>,
  ) {
    if (!payload.workoutSessions.length) return;
    const existing = await manager.find(WorkoutSessionEntity, {
      where: {mercuryUserId: userId},
      select: {workoutDate: true, kind: true, gymName: true},
    });
    const keys = new Set(existing.map((row) => workoutKey(row)));
    const drafts: ImportWorkoutSession[] = [];
    for (const session of payload.workoutSessions) {
      const key = workoutKey(session);
      if (keys.has(key)) {
        results.workoutSessions.skipped += 1;
        continue;
      }
      keys.add(key);
      drafts.push(session);
    }
    if (drafts.length) {
      const sessionRows = drafts.map((draft) =>
        manager.create(WorkoutSessionEntity, {
          userId: null,
          mercuryUserId: userId,
          workoutDate: draft.workoutDate,
          kind: draft.kind,
          bodyParts: draft.bodyParts,
          note: draft.note,
          gymName: draft.gymName,
          runningDistanceKm: draft.runningDistanceKm,
          runningPace: draft.runningPace,
          runningCadence: draft.runningCadence,
          volleyballDurationMinutes: draft.volleyballDurationMinutes,
          volleyballScore: draft.volleyballScore,
          volleyballPosition: draft.volleyballPosition,
        }),
      );
      const saved = await manager.save(WorkoutSessionEntity, sessionRows);
      const setRows: StrengthSetEntity[] = [];
      const climbRows: ClimbingResultEntity[] = [];
      const cardioRows: CardioRecordEntity[] = [];
      drafts.forEach((draft, index) => {
        const sessionId = saved[index].id;
        for (const set of draft.strengthSets) {
          setRows.push(manager.create(StrengthSetEntity, {...set, sessionId}));
        }
        for (const climb of draft.climbingResults) {
          climbRows.push(
            manager.create(ClimbingResultEntity, {...climb, sessionId}),
          );
        }
        for (const cardio of draft.cardioRecords) {
          cardioRows.push(
            manager.create(CardioRecordEntity, {...cardio, sessionId}),
          );
        }
      });
      if (setRows.length) await manager.save(StrengthSetEntity, setRows);
      if (climbRows.length) await manager.save(ClimbingResultEntity, climbRows);
      if (cardioRows.length) await manager.save(CardioRecordEntity, cardioRows);
    }
    results.workoutSessions.added = drafts.length;
  }

  private async importInBodyRecords(
    manager: EntityManager,
    userId: string,
    payload: ReturnType<typeof parseExportImportPayload>,
    results: Record<ExportImportDomain, ExportImportDomainResult>,
  ) {
    if (!payload.inBodyRecords.length) return;
    const existing = await manager.find(InBodyRecordEntity, {
      where: {userId},
      select: {measuredAt: true},
    });
    const keys = new Set(
      existing.map((row) => timestampKey(row.measuredAt)),
    );
    const rows: InBodyRecordEntity[] = [];
    for (const record of payload.inBodyRecords) {
      const key = timestampKey(record.measuredAt);
      if (keys.has(key)) {
        results.inBodyRecords.skipped += 1;
        continue;
      }
      keys.add(key);
      rows.push(
        manager.create(InBodyRecordEntity, {
          ...record,
          userId,
        }),
      );
    }
    if (rows.length) await manager.save(InBodyRecordEntity, rows);
    results.inBodyRecords.added = rows.length;
  }

  private async importMenstrualCycles(
    manager: EntityManager,
    userId: string,
    payload: ReturnType<typeof parseExportImportPayload>,
    results: Record<ExportImportDomain, ExportImportDomainResult>,
    cycleEnabled: boolean,
  ) {
    if (!payload.menstrualCycles.length) return;
    if (!cycleEnabled) {
      results.menstrualCycles.skipped = payload.menstrualCycles.length;
      return;
    }
    const existing = await manager.find(MenstrualCycleEntity, {
      where: {mercuryUserId: userId},
      select: {startedAt: true},
    });
    const keys = new Set(existing.map((row) => row.startedAt));
    const rows: MenstrualCycleEntity[] = [];
    for (const cycle of payload.menstrualCycles) {
      if (keys.has(cycle.startedAt)) {
        results.menstrualCycles.skipped += 1;
        continue;
      }
      keys.add(cycle.startedAt);
      rows.push(
        manager.create(MenstrualCycleEntity, {
          userId: null,
          mercuryUserId: userId,
          startedAt: cycle.startedAt,
          endedAt: cycle.endedAt,
        }),
      );
    }
    if (rows.length) await manager.save(MenstrualCycleEntity, rows);
    results.menstrualCycles.added = rows.length;
  }
}
