import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";

const KST = "Asia/Seoul";
type DailyRow = { date: string; activeUsers: string | number };
type CountRow = { count: string | number };
type AccessLogRow = { id: string; mercuryUserId: string; eventType: "login" | "access"; createdAt: string };

@Injectable()
export class MonitoringService {
  constructor(private readonly dataSource: DataSource) {}

  /** 개인정보 없이 Mercury 계정의 사용 흐름만 반환한다. */
  async usage(days = 30, to = this.todayInKst()) {
    const start = this.addDays(to, -(days - 1));
    const endExclusive = this.addDays(to, 1);
    const startAt = `${start}T00:00:00+09:00`;
    const endAt = `${endExclusive}T00:00:00+09:00`;
    const [registeredRows, rangeActiveRows, dailyRows, signupRows] = await Promise.all([
      this.dataSource.query<CountRow[]>('SELECT COUNT(*)::int AS count FROM mercury_user'),
      this.dataSource.query<CountRow[]>(`SELECT COUNT(DISTINCT activity."mercuryUserId")::int AS count FROM (${this.activityUnion()}) activity WHERE activity."updatedAt" >= $1 AND activity."updatedAt" < $2`, [startAt, endAt]),
      this.dataSource.query<DailyRow[]>(`SELECT (activity."updatedAt" AT TIME ZONE '${KST}')::date::text AS date, COUNT(DISTINCT activity."mercuryUserId")::int AS "activeUsers" FROM (${this.activityUnion()}) activity WHERE activity."updatedAt" >= $1 AND activity."updatedAt" < $2 GROUP BY 1 ORDER BY 1`, [startAt, endAt]),
      this.dataSource.query<DailyRow[]>(`SELECT ("createdAt" AT TIME ZONE '${KST}')::date::text AS date, COUNT(*)::int AS "activeUsers" FROM mercury_user WHERE "createdAt" >= $1 AND "createdAt" < $2 GROUP BY 1 ORDER BY 1`, [startAt, endAt]),
    ]);

    const activeByDate = new Map(dailyRows.map((row) => [row.date, Number(row.activeUsers)]));
    const signupsByDate = new Map(signupRows.map((row) => [row.date, Number(row.activeUsers)]));
    return {
      generatedAt: new Date().toISOString(),
      timezone: KST,
      range: { startDate: start, endDate: to, days },
      totals: { registeredUsers: Number(registeredRows[0]?.count ?? 0), activeUsers: Number(rangeActiveRows[0]?.count ?? 0) },
      daily: this.dates(start, days).map((date) => ({ date, activeUsers: activeByDate.get(date) ?? 0, newUsers: signupsByDate.get(date) ?? 0 })),
    };
  }

  /** 활성: 해당 KST 날짜에 배변·식단·운동·주기 기록을 생성하거나 수정한 통합계정. */
  private activityUnion() {
    return `SELECT "mercuryUserId", "updatedAt" FROM diary_entry WHERE "mercuryUserId" IS NOT NULL UNION ALL SELECT "mercuryUserId", "updatedAt" FROM food_entry WHERE "mercuryUserId" IS NOT NULL UNION ALL SELECT "mercuryUserId", "updatedAt" FROM workout_session WHERE "mercuryUserId" IS NOT NULL UNION ALL SELECT "mercuryUserId", "updatedAt" FROM menstrual_cycle WHERE "mercuryUserId" IS NOT NULL`;
  }

  private todayInKst(): string {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: KST, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const part = (type: string) => parts.find((item) => item.type === type)?.value;
    return `${part("year")}-${part("month")}-${part("day")}`;
  }

  private addDays(date: string, amount: number): string {
    const result = new Date(`${date}T00:00:00.000Z`);
    result.setUTCDate(result.getUTCDate() + amount);
    return result.toISOString().slice(0, 10);
  }

  private dates(start: string, count: number): string[] {
    return Array.from({ length: count }, (_, index) => this.addDays(start, index));
  }

  async accounts(after?: string, date?: string) {
    const source = date
      ? `SELECT DISTINCT "mercuryUserId" AS id
         FROM (${this.activityUnion()}) activity
         WHERE "updatedAt" >= $2::timestamptz
           AND "updatedAt" < $2::timestamptz + INTERVAL '24 hours'`
      : "SELECT mercury_user_id AS id FROM mercury_user";
    const params = date ? [after ?? null, `${date}T00:00:00+09:00`] : [after ?? null];
    const rows = await this.dataSource.query<{ id: string }[]>(
      `SELECT id FROM (${source}) accounts
       WHERE ($1::varchar IS NULL OR id > $1)
       ORDER BY id LIMIT 51`,
      params,
    );
    const ids = rows.slice(0, 50).map(({ id }) => id);
    return { ids, nextCursor: rows.length > 50 ? ids[49] : null };
  }

  async accessLogs(after?: { timestamp: string; id: string }) {
    const pageSize = 50;
    const rows = await this.dataSource.query<AccessLogRow[]>(
      `SELECT id, mercury_user_id AS "mercuryUserId", event_type AS "eventType",
              to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt"
       FROM account_access_log
       ${after ? "WHERE (created_at, id) < ($1::timestamptz, $2::uuid)" : ""}
       ORDER BY created_at DESC, id DESC
       LIMIT ${pageSize + 1}`,
      after ? [after.timestamp, after.id] : [],
    );
    const logs = rows.slice(0, pageSize);
    const last = logs[pageSize - 1];
    return {
      logs,
      nextCursor: rows.length > pageSize ? `${last.createdAt}_${last.id}` : null,
    };
  }
}
