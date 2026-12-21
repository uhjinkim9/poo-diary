import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddUserGoalMode1791763200000 implements MigrationInterface {
  name = "AddUserGoalMode1791763200000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "mercury_user"
      ADD COLUMN "goalMode" varchar(8) NOT NULL DEFAULT 'maintain',
      ADD CONSTRAINT "ck_mercury_user_goal_mode" CHECK ("goalMode" IN ('loss', 'maintain', 'gain'))
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "mercury_user" DROP COLUMN "goalMode"`);
  }
}
