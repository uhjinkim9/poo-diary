import {
  BadRequestException, ForbiddenException, HttpException, Injectable, Logger,
  NotFoundException, ServiceUnavailableException,
} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";
import {randomUUID} from "node:crypto";
import {DataSource, type EntityManager} from "typeorm";
import type {
  AdviceQuestionItem, AdviceQuestionsTodayResponse, AskAdviceQuestionResponse,
} from "@poo-diary/shared";
import {MercuryUserEntity} from "../auth/auth.entities";
import {adviceWindow} from "./advice-context";
import {AdviceQuestionEntity} from "./advice-question.entity";
import type {
  QuestionContext, QuestionMeasurement, QuestionSummary,
} from "./advice-question-context";
import {collectQuestionContext} from "./advice-question-context";
import {positiveLimit} from "./advice-quota";
import {AiAdviceService} from "./ai-advice.service";

const COOLDOWN = "질문 사이에 10초를 기다려 주세요. 잠시 후 다시 질문해 주세요.";


function questionItem(row: AdviceQuestionEntity): AdviceQuestionItem {
  return {id: row.id, question: row.question, answer: row.answer, createdAt: row.createdAt.toISOString()};
}

@Injectable()
export class AdviceQuestionService {
  private readonly logger = new Logger(AdviceQuestionService.name);

  constructor(
    private readonly source: DataSource,
    private readonly config: ConfigService,
    private readonly advice: AiAdviceService,
  ) {}

  private counts(used: number) {
    const dailyLimit = positiveLimit(this.config, "AI_QUESTION_DAILY_LIMIT", 5);
    return {dailyLimit, used, remaining: Math.max(0, dailyLimit - used)};
  }

  private canReset(userId: string) {
    return this.config.get<string>("NODE_ENV") !== "production"
      || this.config.get<string>("AI_QUESTION_RESET_ENABLED") === "true"
      || (this.config.get<string>("AI_QUESTION_RESET_USER_IDS") ?? "")
        .split(",").some((id) => id.trim() === userId);
  }

  async today(userId: string): Promise<AdviceQuestionsTodayResponse> {
    const questionDate = adviceWindow(new Date(), 7).today;
    const rows = await this.source.getRepository(AdviceQuestionEntity).find({
      where: {userId, questionDate},
      order: {createdAt: "DESC", id: "DESC"},
    });
    return {questionDate, ...this.counts(rows.length), canReset: this.canReset(userId), items: rows.map(questionItem)};
  }

  async ask(userId: string, value: unknown): Promise<AskAdviceQuestionResponse> {
    const question = typeof value === "string" ? value.trim() : "";
    if (!question || question.length > 200 || question.includes("\0")) {
      throw new BadRequestException("질문은 1~200자 사이로 입력해 주세요.");
    }
    const window = adviceWindow(new Date(), 7);
    const identity = {userId, questionDate: window.today};
    return this.withLease(userId, async (token, coolingDown) => {
      const used = await this.source.getRepository(AdviceQuestionEntity).countBy(identity);
      if (!this.counts(used).remaining) {
        throw new HttpException("오늘의 AI 질문권을 모두 사용했어요. 내일 다시 이용해 주세요.", 429);
      }
      if (coolingDown) throw new HttpException(COOLDOWN, 429);
      const manager = this.source.manager;
      const profile = await manager.findOne(MercuryUserEntity, {
        where: {id: userId, accountStatus: "ACTIVE"}, select: {goalMode: true, cycleEnabled: true, heightCm: true, gender: true},
      });
      if (!profile) throw new NotFoundException("활성 프로필을 찾지 못했어요.");
      const [summaryRows, measurements, recent] = await Promise.all([
        manager.query<QuestionSummary[]>(`
        SELECT
          gut.*,
          (SELECT count(DISTINCT coalesce("mealGroupId"::text, date_trunc('minute', "recordedAt")::text))::int
             FROM "food_entry" WHERE "mercuryUserId" = $1 AND "recordedAt" BETWEEN $2 AND $3) AS meals,
          (SELECT count(*)::int FROM "workout_session" WHERE "mercuryUserId" = $1 AND "workoutDate" BETWEEN $4 AND $5) AS workouts,
          EXISTS (SELECT 1 FROM "workout_session" WHERE "mercuryUserId" = $1 AND "workoutDate" = $5) AS "workedOutToday"
        FROM (
          SELECT count(*)::int AS bowel,
            count(*) FILTER (WHERE "bristolType" >= 6)::int AS loose,
            count(*) FILTER (WHERE "bristolType" <= 2)::int AS hard,
            count(*) FILTER (WHERE "hasPain")::int AS pain
          FROM "diary_entry" WHERE "mercuryUserId" = $1 AND "recordedAt" BETWEEN $2 AND $3
        ) gut
        `, [userId, window.since, window.now, window.firstDay, window.today]),
        manager.query<QuestionMeasurement[]>(`
          SELECT "weightKg"::float8, "skeletalMuscleKg"::float8, "bodyFatKg"::float8, "bodyFatPercent"::float8
          FROM "inbody_record" WHERE "userId" = $1 AND "measuredAt" BETWEEN $2 AND $3
          AND ("weightKg" IS NOT NULL OR "skeletalMuscleKg" IS NOT NULL OR "bodyFatKg" IS NOT NULL OR "bodyFatPercent" IS NOT NULL)
          ORDER BY "measuredAt" DESC LIMIT 2
        `, [userId, adviceWindow(window.now, 30).since, window.now]),
        collectQuestionContext(manager, userId, profile, window),
      ]);
      const [summary] = summaryRows;
      const bodyProfile = {heightCm: profile.heightCm ?? null, gender: profile.gender ?? null};
      const context: QuestionContext = {
        goalMode: profile.goalMode,
        ...(bodyProfile.heightCm !== null || bodyProfile.gender !== null ? {bodyProfile} : {}),
        summary, measurements, ...recent,
      };
      const generated = await this.advice.requestQuestion(
        question, context, identity.questionDate,
      );
      return this.source.transaction(async (tx) => {
        await this.assertLease(tx, userId, token, true);
        const repo = tx.getRepository(AdviceQuestionEntity);
        const row = await repo.save(repo.create({
          ...identity, question, answer: generated.answer, model: generated.model,
        }));
        return {item: questionItem(row), ...this.counts(used + 1)};
      });
    });
  }

  async reset(userId: string): Promise<AdviceQuestionsTodayResponse> {
    if (!this.canReset(userId)) throw new ForbiddenException();
    const questionDate = adviceWindow(new Date(), 7).today;
    return this.withLease(userId, async (token) => {
      await this.source.transaction(async (tx) => {
        await this.assertLease(tx, userId, token, false);
        await tx.getRepository(AdviceQuestionEntity).delete({userId, questionDate});
      });
      return {questionDate, ...this.counts(0), canReset: true, items: []};
    });
  }

  private async assertLease(tx: EntityManager, userId: string, token: string, success: boolean) {
    const rows = await tx.query<{userId: string}[]>(`
      SELECT "userId" FROM "advice_question_gate"
      WHERE "userId" = $1 AND "token" = $2 AND "busyUntil" > clock_timestamp() FOR UPDATE
    `, [userId, token]);
    if (!rows.length) throw new ServiceUnavailableException("질문 처리 시간이 지났어요. 다시 시도해 주세요.");
    if (success) {
      await tx.query('UPDATE "advice_question_gate" SET "lastSuccess" = clock_timestamp() WHERE "userId" = $1', [userId]);
    }
  }

  private async withLease<T>(userId: string, work: (token: string, coolingDown: boolean) => Promise<T>): Promise<T> {
    const token = randomUUID();
    const [lease] = await this.source.query<{coolingDown: boolean}[]>(`
      INSERT INTO "advice_question_gate" ("userId", "token", "busyUntil")
      VALUES ($1, $2, clock_timestamp() + interval '60 seconds')
      ON CONFLICT ("userId") DO UPDATE SET
        "token" = $2, "busyUntil" = clock_timestamp() + interval '60 seconds'
      WHERE "advice_question_gate"."busyUntil" <= clock_timestamp()
      RETURNING coalesce("lastSuccess" > clock_timestamp() - interval '10 seconds', false) AS "coolingDown"
    `, [userId, token]);
    if (!lease) throw new HttpException("이전 요청을 처리하고 있어요. 잠시 후 다시 질문해 주세요.", 429);
    try {
      return await work(token, lease.coolingDown);
    } finally {
      await this.source.query(`
        UPDATE "advice_question_gate" SET "token" = NULL, "busyUntil" = clock_timestamp()
        WHERE "userId" = $1 AND "token" = $2
      `, [userId, token]).catch(() => this.logger.warn("Could not release advice question lease."));
    }
  }
}
