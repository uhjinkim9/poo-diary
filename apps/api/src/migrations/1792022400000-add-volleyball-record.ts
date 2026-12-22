import type {MigrationInterface, QueryRunner} from "typeorm";

export class AddVolleyballRecord1792022400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`
      ALTER TABLE "workout_session"
        ADD COLUMN "volleyballDurationMinutes" smallint,
        ADD COLUMN "volleyballScore" varchar(100),
        ADD COLUMN "volleyballPosition" varchar(50)
    `);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(`
      ALTER TABLE "workout_session"
        DROP COLUMN "volleyballDurationMinutes",
        DROP COLUMN "volleyballScore",
        DROP COLUMN "volleyballPosition"
    `);
  }
}
