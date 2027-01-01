import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";
import {setTimeout as delay} from "node:timers/promises";
import {DataSource} from "typeorm";
import type {DailyAdvice, TodayAdviceResponse} from "@poo-diary/shared";
import {getDailyAdvicePeriod} from "@poo-diary/shared";
import {MercuryUserEntity} from "../auth/auth.entities";
import {
  adviceWindow,
  collectAdviceContext,
  hasNewRecordsSince,
} from "./advice-context";
import {ADVICE_SCHEMA, parseAdvice} from "./advice-model";
import {
  QUESTION_SYSTEM_PROMPT,
  SYSTEM_PROMPT,
} from "./advice-prompts";
import type {QuestionContext} from "./advice-question-context";
import {AdviceQuota, AI_BUSY, AI_CONGESTED} from "./advice-quota";
import {DailyAdviceEntity} from "./daily-advice.entity";

const QUESTION_MAX_503_RETRIES = 2;

function retryDelay(retryAfter: string | null): number {
  if (!retryAfter?.trim()) return 1_500;
  const value = retryAfter.trim();
  const milliseconds = /^\d+(?:\.\d+)?$/.test(value)
    ? Number(value) * 1_000
    : Date.parse(value) - Date.now();
  return Number.isNaN(milliseconds)
    ? 1_500
    : Math.max(0, Math.min(3_000, milliseconds));
}

@Injectable()
export class AiAdviceService implements OnModuleInit {
  private readonly logger = new Logger(AiAdviceService.name);
  private readonly apiKey: string;
  private readonly model: string;
  private readonly fallbackModel?: string;
  private readonly inFlight = new Map<string, Promise<DailyAdvice>>();

  constructor(
    config: ConfigService,
    private readonly source: DataSource,
    @Optional() private readonly quota?: AdviceQuota,
  ) {
    this.apiKey = config.get<string>("GEMINI_API_KEY")?.trim() ?? "";
    this.model =
      config.get<string>("GEMINI_MODEL")?.trim() || "gemini-3.5-flash-lite";
    const fallback = config.get<string>("GEMINI_FALLBACK_MODEL")?.trim();
    if (fallback && fallback !== this.model) this.fallbackModel = fallback;
  }

  onModuleInit(): void {
    if (!this.apiKey)
      this.logger.warn(
        "GEMINI_API_KEY is unset. Daily advice generation is disabled.",
      );
  }

  async today(userId: string): Promise<TodayAdviceResponse> {
    const {adviceDate} = getDailyAdvicePeriod();
    const existing = await this.source
      .getRepository(DailyAdviceEntity)
      .findOneBy({userId, adviceDate});
    if (!existing) return {available: !!this.apiKey, advice: null};
    const [profile, stale] = await Promise.all([
      this.source
        .getRepository(MercuryUserEntity)
        .findOne({where: {id: userId}, select: {cycleEnabled: true}}),
      hasNewRecordsSince(this.source.manager, userId, existing.createdAt),
    ]);
    return {
      available: !!this.apiKey,
      advice: this.toDto(existing, profile?.cycleEnabled === true, stale),
    };
  }

  async generateToday(
    userId: string,
    options?: {refresh?: boolean},
  ): Promise<TodayAdviceResponse> {
    const window = adviceWindow(new Date());
    const {adviceDate} = getDailyAdvicePeriod(window.now);
    const refresh = options?.refresh === true;
    const key = `${adviceDate}:${userId}`;
    let pending = this.inFlight.get(key);
    if (!pending) {
      pending = this.generate(userId, adviceDate, window, refresh).finally(() =>
        this.inFlight.delete(key),
      );
      this.inFlight.set(key, pending);
    }
    return {available: !!this.apiKey, advice: await pending};
  }

  private async generate(
    userId: string,
    adviceDate: string,
    window: ReturnType<typeof adviceWindow>,
    refresh = false,
  ) {
    const identity = {userId, adviceDate};
    const profile = await this.source.manager.findOne(MercuryUserEntity, {
      where: {id: userId, accountStatus: "ACTIVE"},
      select: {goalMode: true, cycleEnabled: true, heightCm: true, gender: true},
    });
    if (!profile) throw new NotFoundException("활성 프로필을 찾지 못했어요.");
    const existing = await this.source
      .getRepository(DailyAdviceEntity)
      .findOneBy(identity);
    if (existing && !refresh)
      return this.toDto(existing, profile.cycleEnabled, false);
    if (!this.apiKey) {
      throw new ServiceUnavailableException(
        "Gemini API 키가 설정되지 않아 팁을 생성할 수 없어요.",
      );
    }

    const context = await collectAdviceContext(
      this.source.manager,
      userId,
      profile,
      window,
    );
    const generated = await this.requestAdvice(context);

    return this.source.transaction(async (manager) => {
      const current = await manager.findOne(MercuryUserEntity, {
        where: {id: userId, accountStatus: "ACTIVE"},
        select: {cycleEnabled: true},
        lock: {mode: "pessimistic_read"},
      });
      if (!current) throw new NotFoundException("활성 프로필을 찾지 못했어요.");
      if (!current.cycleEnabled)
        generated.content.gutAndCycleNote.cycleNote = null;
      const repo = manager.getRepository(DailyAdviceEntity);
      // A concurrent request on another API replica may already have saved this date.
      const values = {
        ...identity,
        ...generated.content,
        rawModel: generated.model,
        recordBasis: {
          bowelEntries: context.gut.recorded,
          noBowelDays: context.gut.noBowelDays,
          meals: context.meals.count,
          taggedMeals: context.meals.taggedMeals,
          workouts: context.workouts.sessions,
          inBodyDate: context.inBodyMeasurements[0]?.measuredDate ?? null,
        },
      };
      if (refresh) {
        // 새 기록이 쌓여 다시 분석을 요청한 경우, 오늘의 팁을 새 내용으로 덮어쓴다.
        const updated = await repo.update(identity, {
          ...values,
          createdAt: new Date(),
        });
        if (!updated.affected) {
          await repo
            .createQueryBuilder()
            .insert()
            .values(values)
            .orIgnore()
            .execute();
        }
      } else {
        await repo
          .createQueryBuilder()
          .insert()
          .values(values)
          .orIgnore()
          .execute();
      }
      const saved = await repo.findOneByOrFail(identity);
      return this.toDto(saved, current.cycleEnabled, false);
    });
  }

  private async requestAdvice(
    context: Awaited<ReturnType<typeof collectAdviceContext>>,
  ) {
    let failure = "request failed before the response";
    let upstreamStatus: number | undefined;
    const signal = AbortSignal.timeout(25_000);
    try {
      const request: RequestInit = {
        method: "POST",
        redirect: "error",
        signal,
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
            temperature: 0.5,
            maxOutputTokens: 1024,
          },
        }),
      };
      const fetchModel = async (model: string) => {
        await this.quota?.geminiAttempt();
        return fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          request,
        );
      };
      let model = this.model;
      let response = await fetchModel(model);
      if (response.status === 429 || response.status === 503) {
        const waitMs = retryDelay(response.headers.get("retry-after"));
        await response.body?.cancel();
        failure = `retry after HTTP ${response.status}`;
        await delay(waitMs, undefined, {signal});
        response = await fetchModel(model);
      }
      if (this.fallbackModel && [404, 429, 503].includes(response.status)) {
        await response.body?.cancel();
        failure = `fallback after HTTP ${response.status}`;
        model = this.fallbackModel;
        response = await fetchModel(model);
      }
      if (!response.ok) {
        upstreamStatus = response.status;
        failure = `HTTP ${response.status}`;
        const errorPayload: unknown = await response.json().catch(() => null);
        const reasons = (
          errorPayload as {error?: {details?: {reason?: string}[]}} | null
        )?.error?.details;
        if (Array.isArray(reasons)) {
          const knownReason = reasons.find(
            (detail) =>
              detail?.reason === "API_KEY_INVALID" ||
              detail?.reason === "API_KEY_SERVICE_BLOCKED" ||
              detail?.reason === "API_KEY_HTTP_REFERRER_BLOCKED" ||
              detail?.reason === "API_KEY_IP_ADDRESS_BLOCKED" ||
              detail?.reason === "SERVICE_DISABLED" ||
              detail?.reason === "BILLING_DISABLED",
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
        model: (payload.modelVersion ?? model).slice(0, 100),
        content: parseAdvice(answer, context.cycle !== undefined),
      };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      if (
        signal.aborted ||
        (error instanceof Error && error.name === "TimeoutError")
      ) {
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

  async requestQuestion(question: string, context: QuestionContext, questionDate: string) {
    if (!this.apiKey) {
      throw new ServiceUnavailableException("AI 질문을 이용할 수 없어요.");
    }
    const {bowel, loose, hard, pain, meals, workouts, workedOutToday} = context.summary;
    const input: QuestionContext = {
      goalMode: context.goalMode,
      ...(context.bodyProfile ? {bodyProfile: context.bodyProfile} : {}),
      summary: {bowel, loose, hard, pain, meals, workouts, workedOutToday},
      measurements: context.measurements.map(({weightKg, skeletalMuscleKg, bodyFatKg, bodyFatPercent}) => ({
        weightKg, skeletalMuscleKg, bodyFatKg, bodyFatPercent,
      })),
      ...(context.meals ? {meals: context.meals} : {}),
      ...(context.workouts ? {workouts: context.workouts} : {}),
      ...(context.cycle ? {cycle: context.cycle} : {}),
    };
    const signal = AbortSignal.timeout(25_000);
    const request = {
      method: "POST",
      redirect: "error" as const,
      signal,
      headers: {
        "x-goog-api-key": this.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        systemInstruction: {parts: [{text: QUESTION_SYSTEM_PROMPT}]},
        contents: [{
          role: "user",
          parts: [
            {text: `[사용자 질문]\n${question}`},
            {text: `[최근 기록 요약(비식별)]\n${JSON.stringify(input)}`},
          ],
        }],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object",
            properties: {answer: {type: "string"}},
            required: ["answer"],
          },
          maxOutputTokens: 1024,
        },
      }),
    };
    const call = async (model: string, date?: string) => {
      await this.quota?.geminiAttempt(date);
      return fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        request,
      );
    };
    let model = this.model;
    let failure = "request failed before response";
    try {
      let response = await call(model, questionDate);
      // 503은 잠시 뒤 같은 모델로 재시도한다. 첫 호출에서 이미 questions/day를 예약했으므로
      // 재시도에는 questionDate를 넘기지 않아 일일 질문 한도가 중복 차감되지 않게 한다.
      for (
        let attempt = 0;
        response.status === 503 && attempt < QUESTION_MAX_503_RETRIES;
        attempt += 1
      ) {
        const waitMs = retryDelay(response.headers.get("retry-after"));
        await response.body?.cancel();
        failure = "HTTP 503";
        await delay(waitMs, undefined, {signal});
        response = await call(model);
      }
      if (this.fallbackModel && [404, 503].includes(response.status)) {
        await response.body?.cancel();
        failure = `fallback after HTTP ${response.status}`;
        model = this.fallbackModel;
        response = await call(model);
      }
      if (response.status === 429) {
        await response.body?.cancel();
        throw new ServiceUnavailableException(AI_BUSY);
      }
      if (response.status === 503) {
        await response.body?.cancel();
        this.logger.warn(
          `Advice question Gemini failed for ${JSON.stringify(model)}: HTTP 503 after retries.`,
        );
        throw new ServiceUnavailableException(AI_CONGESTED);
      }
      if (!response.ok) {
        failure = `HTTP ${response.status}`;
        await response.body?.cancel();
        throw new Error("Gemini rejected the question");
      }
      failure = "invalid response JSON";
      const payload = await response.json();
      const candidate = payload?.candidates?.[0];
      failure =
        candidate?.finishReason === "MAX_TOKENS" ? "response reached token limit"
          : candidate?.finishReason === "SAFETY" ? "response blocked by safety filter"
          : "no complete candidate";
      if (candidate?.finishReason !== "STOP")
        throw new Error("Incomplete answer");
      failure = "invalid structured answer";
      const text = candidate.content.parts
        .filter((part: {thought?: boolean}) => !part.thought)
        .map((part: {text?: string}) => part.text ?? "")
        .join("");
      const result: {answer?: unknown} = JSON.parse(text);
      const answer =
        typeof result?.answer === "string" ? result.answer.trim() : "";
      if (
        !answer ||
        answer.length > 800 ||
        /\b(?:loose|hard|pain|foodTags|recentTags|topTags|expectedStart|daysSinceLastWorkout|lastWorkoutStreak|goalMode|noBowelDays|bloatingMentions|discomfortMentions|recentRecordsFrom|inBodyChange)\b/i.test(
          answer,
        )
      ) {
        throw new Error("Invalid answer");
      }
      return {answer, model};
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      if (signal.aborted) failure = "request timed out";
      this.logger.warn(`Advice question Gemini failed for ${JSON.stringify(model)}: ${failure}.`);
      throw new BadGatewayException(
        "AI 답변을 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    }
  }

  private toDto(
    row: DailyAdviceEntity,
    cycleEnabled: boolean,
    stale = false,
  ): DailyAdvice {
    return {
      id: row.id,
      adviceDate: row.adviceDate,
      createdAt: row.createdAt.toISOString(),
      recordBasis: row.recordBasis,
      stale,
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
