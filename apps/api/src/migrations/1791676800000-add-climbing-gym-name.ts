import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddClimbingGymName1791676800000 implements MigrationInterface {
  name = "AddClimbingGymName1791676800000";

  async up(q: QueryRunner) {
    // 클라이밍 세션에 선택으로 남기는 암장 이름. 기존 기록은 NULL로 남고 그대로 읽힌다.
    await q.query(
      `ALTER TABLE "workout_session" ADD COLUMN IF NOT EXISTS "gymName" varchar(100) NULL`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(
      `ALTER TABLE "workout_session" DROP COLUMN IF EXISTS "gymName"`,
    );
  }
}
