import {Injectable, ServiceUnavailableException} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";
import {DataSource, type EntityManager} from "typeorm";

const pacificDay = new Intl.DateTimeFormat("en-CA", {timeZone: "America/Los_Angeles"});
export const AI_BUSY = "AI 요청이 잠시 몰렸어요. 1분 뒤 다시 질문해 주세요.";
export const AI_CONGESTED = "AI 서버가 잠시 혼잡해요. 잠시 후 다시 질문해 주세요.";
export const AI_GLOBAL_LIMIT = "오늘 전체 AI 질문 한도가 마감됐어요. 내일 다시 이용해 주세요.";

export function positiveLimit(config: ConfigService, key: string, fallback: number) {
  const value = Number(config.get<string>(key));
  return Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647
    ? value
    : fallback;
}

async function reserve(manager: EntityManager, scope: string, window: string, limit: number) {
  const rows = await manager.query<{used: number}[]>(`
    INSERT INTO "advice_quota" ("scope", "window", "used") VALUES ($1, $2, 1)
    ON CONFLICT ("scope") DO UPDATE SET
      "used" = CASE WHEN "advice_quota"."window" = $2 THEN "advice_quota"."used" + 1 ELSE 1 END,
      "window" = $2
    WHERE "advice_quota"."window" < $2
       OR ("advice_quota"."window" = $2 AND "advice_quota"."used" < $3)
    RETURNING "used"
  `, [scope, window, limit]);
  return rows.length > 0;
}

@Injectable()
export class AdviceQuota {
  constructor(private readonly source: DataSource, private readonly config: ConfigService) {}

  async geminiAttempt(questionDate?: string, now = new Date()) {
    const rpm = positiveLimit(this.config, "AI_GEMINI_RPM_LIMIT", 5);
    const rpd = positiveLimit(this.config, "AI_GEMINI_RPD_LIMIT", 150);
    await this.source.transaction(async (manager) => {
      // All app instances serialize reservations on the shared daily quota row.
      const day = pacificDay.format(now);
      if (!(await reserve(manager, "gemini/day", day, rpd))) {
        throw new ServiceUnavailableException(AI_BUSY);
      }
      if (questionDate) {
        const limit = positiveLimit(this.config, "AI_QUESTION_GLOBAL_DAILY_LIMIT", 100);
        if (!(await reserve(manager, "questions/day", questionDate, limit))) {
          throw new ServiceUnavailableException(AI_GLOBAL_LIMIT);
        }
      }
      await manager.query(`DELETE FROM "advice_gemini_attempt" WHERE "at" <= clock_timestamp() - interval '60 seconds'`);
      const [recent] = await manager.query<{count: number}[]>('SELECT count(*)::int AS count FROM "advice_gemini_attempt"');
      if (recent.count >= rpm) throw new ServiceUnavailableException(AI_BUSY);
      await manager.query('INSERT INTO "advice_gemini_attempt" DEFAULT VALUES');
    });
  }
}
