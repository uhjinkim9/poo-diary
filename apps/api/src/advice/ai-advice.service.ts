import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";
import {Cron} from "@nestjs/schedule";
import {DataSource} from "typeorm";
import type {DailyAdvice, TodayAdviceResponse} from "@poo-diary/shared";
import {MercuryUserEntity} from "../auth/auth.entities";
import {
  activeAdviceUsers,
  adviceWindow,
  collectAdviceContext,
  SEOUL_ZONE,
} from "./advice-context";
import {ADVICE_SCHEMA, parseAdvice} from "./advice-model";
import {DailyAdviceEntity} from "./daily-advice.entity";

const SYSTEM_PROMPT = [
  "일상 웰니스 참고용 팁을 존댓말 한국어로 간결하게 작성한다.",
  "기록을 바탕으로 식사 구성·식사량·열량 방향과 예시 메뉴 2~3개, 주당 운동 횟수와 오늘 강도·휴식, 장 컨디션 관찰을 제안한다.",
  "열량과 탄단지는 정성적인 방향과 일반적인 식사 분량 예시만 제안한다. 단식, 극단적 제한, 치료나 진단, 약물, 정확한 영양 처방은 제공하지 않는다.",
  "자료가 부족하면 그 사실을 표시하고 보수적인 선택지를 설명한다. 기록된 증상의 원인이나 미래 상태를 단정하지 않는다.",
  "주기 정보가 입력에 있으면 참고용 추정임을 밝히고 cycleNote에만 반영한다. 다른 필드는 주기와 무관하게 작성한다. 정보가 없으면 cycleNote는 null이다.",
].join(" ");

@Injectable()
export class AiAdviceService implements OnModuleInit {
  private readonly logger = new Logger(AiAdviceService.name);
  private readonly apiKey: string;
  private readonly model: string;

  constructor(
    config: ConfigService,
    private readonly source: DataSource,
  ) {
    this.apiKey = config.get<string>("GEMINI_API_KEY")?.trim() ?? "";
    this.model =
      config.get<string>("GEMINI_MODEL")?.trim() || "gemini-3.5-flash-lite";
  }

  onModuleInit(): void {
    if (!this.apiKey)
      this.logger.warn(
        "GEMINI_API_KEY is unset. Daily advice generation is disabled.",
      );
  }

  async today(userId: string): Promise<TodayAdviceResponse> {
    const {today} = adviceWindow(new Date());
    const existing = await this.source
      .getRepository(DailyAdviceEntity)
      .findOneBy({userId, adviceDate: today});
    const profile =
      existing &&
      (await this.source
        .getRepository(MercuryUserEntity)
        .findOne({where: {id: userId}, select: {cycleEnabled: true}}));
    return {
      available: !!this.apiKey,
      advice: existing
        ? this.toDto(existing, profile?.cycleEnabled === true)
        : null,
    };
  }

  async generateToday(userId: string): Promise<TodayAdviceResponse> {
    const advice = await this.generate(userId, adviceWindow(new Date()));
    return {available: !!this.apiKey, advice};
  }

  @Cron("0 0 8 * * *", {timeZone: SEOUL_ZONE, waitForCompletion: true})
  async publishMorningAdvice(): Promise<void> {
    if (!this.apiKey) return;
    const window = adviceWindow(new Date());
    const users = await activeAdviceUsers(this.source.manager, window);
    let failed = 0;
    for (const {id} of users) {
      try {
        await this.generate(id, window);
      } catch (error) {
        if (!(error instanceof ConflictException)) failed++;
      }
    }
    if (failed)
      this.logger.warn(
        `Daily advice generation failed for ${failed} accounts.`,
      );
  }

  private generate(userId: string, window: ReturnType<typeof adviceWindow>) {
    return this.source.transaction(async (manager) => {
      const profile = await manager.findOne(MercuryUserEntity, {
        where: {id: userId, accountStatus: "ACTIVE"},
        select: {goalMode: true, cycleEnabled: true},
      });
      if (!profile) throw new NotFoundException("활성 프로필을 찾지 못했어요.");

      const repo = manager.getRepository(DailyAdviceEntity);
      const identity = {userId, adviceDate: window.today};
      const [lock] = await manager.query<{acquired: boolean}[]>(
        "SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired",
        [`daily-advice:${window.today}:${userId}`],
      );
      if (!lock.acquired)
        throw new ConflictException(
          "오늘의 팁을 생성하고 있어요. 잠시 후 다시 확인해 주세요.",
        );
      const existing = await repo.findOneBy(identity);
      if (existing) return this.toDto(existing, profile.cycleEnabled);
      if (!this.apiKey)
        throw new ServiceUnavailableException(
          "Gemini API 키가 설정되지 않아 팁을 생성할 수 없어요.",
        );

      const context = await collectAdviceContext(
        manager,
        userId,
        profile,
        window,
      );
      const generated = await this.requestAdvice(context);
      const current = await manager.findOne(MercuryUserEntity, {
        where: {id: userId, accountStatus: "ACTIVE"},
        select: {cycleEnabled: true},
      });
      if (!current) throw new NotFoundException("활성 프로필을 찾지 못했어요.");
      if (!current.cycleEnabled)
        generated.content.gutAndCycleNote.cycleNote = null;
      const saved = await repo.save(
        repo.create({
          ...identity,
          ...generated.content,
          rawModel: generated.model,
        }),
      );
      return this.toDto(saved, current.cycleEnabled);
    });
  }

  private async requestAdvice(
    context: Awaited<ReturnType<typeof collectAdviceContext>>,
  ) {
    let failure = "request failed before the response";
    let upstreamStatus: number | undefined;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
      const response = await fetch(url, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(25_000),
        headers: {
          "x-goog-api-key": this.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: {parts: [{text: SYSTEM_PROMPT}]},
          contents: [{role: "user", parts: [{text: JSON.stringify(context)}]}],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: ADVICE_SCHEMA,
          },
        }),
      });
      if (!response.ok) {
        upstreamStatus = response.status;
        failure = `HTTP ${response.status}`;
        const errorPayload: unknown = await response.json().catch(() => null);
        const reasons = (errorPayload as {error?: {details?: {reason?: string}[]}} | null)
          ?.error?.details;
        if (Array.isArray(reasons)) {
          const knownReason = reasons.find(({reason}) =>
            reason === "API_KEY_INVALID" ||
            reason === "API_KEY_SERVICE_BLOCKED" ||
            reason === "API_KEY_HTTP_REFERRER_BLOCKED" ||
            reason === "API_KEY_IP_ADDRESS_BLOCKED" ||
            reason === "SERVICE_DISABLED" ||
            reason === "BILLING_DISABLED",
          )?.reason;
          if (knownReason) failure += ` (${knownReason})`;
        }
        throw new Error("Gemini request rejected");
      }
      failure = "unreadable response";
      const payload = (await response.json()) as {
        modelVersion?: string;
        candidates?: {
          finishReason?: string;
          content?: {parts?: {text?: string; thought?: boolean}[]};
        }[];
      };
      const candidate = payload.candidates?.[0];
      const answer = candidate?.content?.parts
        ?.filter(({thought}) => !thought)
        .map(({text}) => text ?? "")
        .join("");
      if (candidate?.finishReason !== "STOP" || !answer) {
        failure =
          candidate?.finishReason === "MAX_TOKENS"
            ? "response reached the token limit"
            : candidate?.finishReason === "SAFETY"
              ? "response blocked by a safety filter"
              : "no complete candidate returned";
        throw new Error("Incomplete Gemini response");
      }
      failure = "invalid structured advice";
      return {
        model: (payload.modelVersion ?? this.model).slice(0, 100),
        content: parseAdvice(answer, context.cycle !== undefined),
      };
    } catch (error) {
      if (failure === "request failed before the response" &&
          error instanceof Error && error.name === "TimeoutError") {
        failure = "request timed out";
      }
      this.logger.warn(`Daily advice Gemini failed: ${failure}.`);
      throw new BadGatewayException(
        upstreamStatus === 404
          ? "설정된 Gemini 모델로 AI 팁을 생성할 수 없어요. 서버의 모델 설정을 확인해 주세요."
          : "AI 팁을 생성하지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    }
  }

  private toDto(row: DailyAdviceEntity, cycleEnabled: boolean): DailyAdvice {
    return {
      id: row.id,
      adviceDate: row.adviceDate,
      createdAt: row.createdAt.toISOString(),
      summary: row.summary,
      nutritionAndMeals: row.nutritionAndMeals,
      workoutAndRest: row.workoutAndRest,
      gutAndCycleNote: {
        ...row.gutAndCycleNote,
        cycleNote: cycleEnabled ? row.gutAndCycleNote.cycleNote : null,
      },
    };
  }
}
