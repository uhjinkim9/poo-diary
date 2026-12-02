import { MigrationInterface, QueryRunner } from "typeorm";

/** 과거에 생성됐을 수 있는 개인 구분 컬럼을 제거한다. */
export class RemoveStrengthSetPerson1790557200000 implements MigrationInterface {
  name = "RemoveStrengthSetPerson1790557200000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`ALTER TABLE "strength_set" DROP COLUMN IF EXISTS "person"`);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(`ALTER TABLE "strength_set" ADD COLUMN IF NOT EXISTS "person" varchar(20)`);
  }
}
