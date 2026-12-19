import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddCardioRecords1791590400000 implements MigrationInterface {
  name = "AddCardioRecords1791590400000";

  async up(q: QueryRunner) {
    // 유산소 세션(kind = "cardio")에 기구별 기록을 여러 개 붙일 수 있는 자식 표.
    // 기존 운동 기록은 이 표에 행이 없을 뿐 그대로 읽힌다.
    await q.query(`CREATE TABLE IF NOT EXISTS "cardio_record" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "sessionId" uuid NOT NULL REFERENCES "workout_session"("id") ON DELETE CASCADE, "position" smallint NOT NULL DEFAULT 0, "machine" varchar(20) NOT NULL, "durationMinutes" smallint NULL, "durationSeconds" smallint NULL, "calories" smallint NULL, "speedKmh" decimal(5,2) NULL, "inclinePercent" decimal(5,2) NULL, "distanceKm" decimal(7,2) NULL, "level" smallint NULL, "cadenceRpm" smallint NULL, "steps" integer NULL)`);
    await q.query(`CREATE INDEX IF NOT EXISTS "idx_cardio_record_session" ON "cardio_record" ("sessionId")`);
  }

  async down(q: QueryRunner) {
    await q.query(`DROP TABLE IF EXISTS "cardio_record"`);
  }
}
