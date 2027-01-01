import type {MigrationInterface, QueryRunner} from "typeorm";

/**
 * 홈(/) 팝업 공지와 사용자별 닫기 기록.
 * - popup_notice: 어드민이 관리하는 공지(기간·숨김 옵션·활성·우선순위·CTA·썸네일).
 * - popup_notice_dismissal: 계정별 닫기 기록. dismissedUntil이 NULL이면 영구 닫기(일회용 공지).
 */
export class AddPopupNotices1792281600000 implements MigrationInterface {
  name = "AddPopupNotices1792281600000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "popup_notice" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "title" varchar(100) NOT NULL,
        "body" text NOT NULL,
        "thumbnailUrl" text NULL,
        "startsAt" timestamptz NOT NULL,
        "endsAt" timestamptz NOT NULL,
        "allowHideDay" boolean NOT NULL DEFAULT true,
        "allowHideWeek" boolean NOT NULL DEFAULT true,
        "isActive" boolean NOT NULL DEFAULT true,
        "priority" integer NOT NULL DEFAULT 0,
        "ctaLabel" varchar(30) NULL,
        "ctaUrl" varchar(1024) NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "ck_popup_notice_period" CHECK ("endsAt" > "startsAt"),
        CONSTRAINT "ck_popup_notice_priority" CHECK ("priority" >= -1000 AND "priority" <= 1000)
      )
    `);
    await q.query(`
      CREATE INDEX IF NOT EXISTS "idx_popup_notice_active"
      ON "popup_notice" ("isActive", "priority" DESC, "createdAt" DESC)
    `);
    await q.query(`
      CREATE TABLE IF NOT EXISTS "popup_notice_dismissal" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "noticeId" uuid NOT NULL REFERENCES "popup_notice"("id") ON DELETE CASCADE,
        "userId" varchar(255) NOT NULL,
        "mode" varchar(10) NOT NULL,
        "dismissedUntil" timestamptz NULL,
        "dismissedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "ck_popup_notice_dismissal_mode" CHECK ("mode" IN ('once', 'day', 'week'))
      )
    `);
    await q.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_popup_notice_dismissal_notice_user"
      ON "popup_notice_dismissal" ("noticeId", "userId")
    `);
    await q.query(`
      CREATE INDEX IF NOT EXISTS "idx_popup_notice_dismissal_user"
      ON "popup_notice_dismissal" ("userId")
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "popup_notice_dismissal"`);
    await q.query(`DROP TABLE IF EXISTS "popup_notice"`);
  }
}
