import {Injectable, NotFoundException} from "@nestjs/common";
import {EXPORT_FORMAT_VERSION} from "@poo-diary/shared";
import {DataSource} from "typeorm";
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

export {EXPORT_FORMAT_VERSION};

type InternalIds = {userId?: unknown; mercuryUserId?: unknown};

function withoutInternalIds<T extends object>(
  row: T,
): Omit<T, keyof InternalIds> {
  const {userId: _userId, mercuryUserId: _mercuryUserId, ...rest} = row as T &
    InternalIds;
  return rest;
}

function groupBySession<T extends {sessionId: string}>(
  rows: T[],
): Map<string, Omit<T, "sessionId">[]> {
  const grouped = new Map<string, Omit<T, "sessionId">[]>();
  for (const row of rows) {
    const {sessionId, ...rest} = row;
    const list = grouped.get(sessionId) ?? [];
    list.push(rest);
    grouped.set(sessionId, list);
  }
  return grouped;
}

@Injectable()
export class ExportService {
  constructor(private readonly dataSource: DataSource) {}

  /** 로그인한 사용자의 기록 전체를 한 번에 내려받을 수 있는 JSON으로 만든다. */
  async exportUser(userId: string) {
    const profile = await this.dataSource
      .getRepository(MercuryUserEntity)
      .findOne({
        where: {id: userId},
        select: {
          id: true,
          email: true,
          displayName: true,
          goalMode: true,
          cycleEnabled: true,
          createdAt: true,
        },
      });
    if (!profile) throw new NotFoundException("사용자 정보를 찾을 수 없어요.");

    const [
      diaryEntries,
      dailyBowelStatuses,
      foodEntries,
      workoutSessions,
      inBodyRecords,
    ] = await Promise.all([
      this.dataSource.getRepository(DiaryEntryEntity).find({
        where: {mercuryUserId: userId},
        order: {recordedAt: "DESC", id: "DESC"},
      }),
      this.dataSource.getRepository(DailyBowelStatusEntity).find({
        where: {mercuryUserId: userId},
        order: {statusDate: "DESC", id: "DESC"},
      }),
      this.dataSource.getRepository(FoodEntryEntity).find({
        where: {mercuryUserId: userId},
        order: {recordedAt: "DESC", id: "DESC"},
      }),
      this.dataSource.getRepository(WorkoutSessionEntity).find({
        where: {mercuryUserId: userId},
        order: {workoutDate: "DESC", id: "DESC"},
      }),
      this.dataSource.getRepository(InBodyRecordEntity).find({
        where: {userId},
        order: {measuredAt: "DESC", id: "DESC"},
      }),
    ]);

    const [strengthSets, climbingResults, cardioRecords] = await Promise.all([
      this.dataSource.query<StrengthSetEntity[]>(
        `SELECT s.id, s."sessionId", s.exercise, s."setNumber", s."weightKg", s.reps
           FROM "strength_set" s
           JOIN "workout_session" w ON w.id = s."sessionId"
          WHERE w."mercuryUserId" = $1
          ORDER BY s."setNumber" ASC, s.id ASC`,
        [userId],
      ),
      this.dataSource.query<ClimbingResultEntity[]>(
        `SELECT c.id, c."sessionId", c.level, c."successCount"
           FROM "climbing_result" c
           JOIN "workout_session" w ON w.id = c."sessionId"
          WHERE w."mercuryUserId" = $1
          ORDER BY c.level ASC, c.id ASC`,
        [userId],
      ),
      this.dataSource.query<CardioRecordEntity[]>(
        `SELECT c.id, c."sessionId", c.position, c.machine, c."durationMinutes",
                c."durationSeconds", c.calories, c."speedKmh", c."inclinePercent",
                c."distanceKm", c.level, c."cadenceRpm", c.steps
           FROM "cardio_record" c
           JOIN "workout_session" w ON w.id = c."sessionId"
          WHERE w."mercuryUserId" = $1
          ORDER BY c.position ASC, c.id ASC`,
        [userId],
      ),
    ]);

    const strengthBySession = groupBySession(strengthSets);
    const climbingBySession = groupBySession(climbingResults);
    const cardioBySession = groupBySession(cardioRecords);

    const exportedWorkouts = workoutSessions.map((session) => ({
      ...withoutInternalIds(session),
      strengthSets: strengthBySession.get(session.id) ?? [],
      climbingResults: climbingBySession.get(session.id) ?? [],
      cardioRecords: cardioBySession.get(session.id) ?? [],
    }));

    const menstrualCycles = profile.cycleEnabled
      ? await this.dataSource.getRepository(MenstrualCycleEntity).find({
          where: {mercuryUserId: userId},
          order: {startedAt: "DESC", id: "DESC"},
        })
      : [];

    return {
      formatVersion: EXPORT_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      profile: {
        id: profile.id,
        email: profile.email,
        displayName: profile.displayName,
        goalMode: profile.goalMode,
        cycleEnabled: profile.cycleEnabled,
        createdAt: profile.createdAt,
      },
      diaryEntries: diaryEntries.map(withoutInternalIds),
      dailyBowelStatuses: dailyBowelStatuses.map(withoutInternalIds),
      foodEntries: foodEntries.map(withoutInternalIds),
      workoutSessions: exportedWorkouts,
      inBodyRecords: inBodyRecords.map(withoutInternalIds),
      ...(profile.cycleEnabled
        ? {menstrualCycles: menstrualCycles.map(withoutInternalIds)}
        : {}),
    };
  }
}
