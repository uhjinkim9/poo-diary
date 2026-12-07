import { MigrationInterface, QueryRunner } from "typeorm";

export class RemoveBowelCheerReminders1791072000000 implements MigrationInterface {
  name = "RemoveBowelCheerReminders1791072000000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`ALTER TABLE "discord_reminder_setting" DROP COLUMN IF EXISTS "bowelCheerEnabled"`);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(`ALTER TABLE "discord_reminder_setting" ADD COLUMN IF NOT EXISTS "bowelCheerEnabled" boolean NOT NULL DEFAULT false`);
  }
}
