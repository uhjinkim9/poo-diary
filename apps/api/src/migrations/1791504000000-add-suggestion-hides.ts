import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddSuggestionHides1791504000000 implements MigrationInterface {
  name = "AddSuggestionHides1791504000000";

  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE IF NOT EXISTS "suggestion_hide" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "scope" varchar(20) NOT NULL, "label" varchar(200) NOT NULL, "labelKey" varchar(200) NOT NULL, "userId" varchar(36) NULL, "mercuryUserId" varchar(255) NULL, "createdAt" timestamptz NOT NULL DEFAULT now())`);
    // 계정 종류별로 userId/mercuryUserId 중 하나만 값이 들어가므로, NULL을 빈 문자열로 바꿔 중복을 막는다.
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_suggestion_hide_owner_label" ON "suggestion_hide" ("scope", "labelKey", COALESCE("userId", ''), COALESCE("mercuryUserId", ''))`);
    await q.query(`CREATE INDEX IF NOT EXISTS "idx_suggestion_hide_owner" ON "suggestion_hide" ("mercuryUserId", "userId", "scope")`);
  }

  async down(q: QueryRunner) {
    await q.query(`DROP TABLE IF EXISTS "suggestion_hide"`);
  }
}
