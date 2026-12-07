import { MigrationInterface, QueryRunner } from "typeorm";

/** Curation Space의 KST 일별 활성 사용자 집계를 위한 범위 조회 인덱스. */
export class AddMonitoringActivityIndexes1791158400000 implements MigrationInterface {
  name = "AddMonitoringActivityIndexes1791158400000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_diary_entry_monitoring_activity" ON "diary_entry" ("updatedAt") WHERE "mercuryUserId" IS NOT NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_food_entry_monitoring_activity" ON "food_entry" ("updatedAt") WHERE "mercuryUserId" IS NOT NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_workout_session_monitoring_activity" ON "workout_session" ("updatedAt") WHERE "mercuryUserId" IS NOT NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_menstrual_cycle_monitoring_activity" ON "menstrual_cycle" ("updatedAt") WHERE "mercuryUserId" IS NOT NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_mercury_user_monitoring_signup" ON "mercury_user" ("createdAt")`);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_mercury_user_monitoring_signup"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_menstrual_cycle_monitoring_activity"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_workout_session_monitoring_activity"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_food_entry_monitoring_activity"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_diary_entry_monitoring_activity"`);
  }
}
