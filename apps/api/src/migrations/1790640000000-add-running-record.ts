import { MigrationInterface, QueryRunner } from "typeorm";

export class AddRunningRecord1790640000000 implements MigrationInterface {
  name = "AddRunningRecord1790640000000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`ALTER TABLE "workout_session" ADD COLUMN IF NOT EXISTS "runningDistanceKm" decimal(7,2) NULL`);
    await queryRunner.query(`ALTER TABLE "workout_session" ADD COLUMN IF NOT EXISTS "runningPace" varchar(20) NULL`);
    await queryRunner.query(`ALTER TABLE "workout_session" ADD COLUMN IF NOT EXISTS "runningCadence" smallint NULL`);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(`ALTER TABLE "workout_session" DROP COLUMN IF EXISTS "runningCadence"`);
    await queryRunner.query(`ALTER TABLE "workout_session" DROP COLUMN IF EXISTS "runningPace"`);
    await queryRunner.query(`ALTER TABLE "workout_session" DROP COLUMN IF EXISTS "runningDistanceKm"`);
  }
}
