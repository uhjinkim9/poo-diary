import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddAccountAccessLogs1791244800000 implements MigrationInterface {
  name = "AddAccountAccessLogs1791244800000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "account_access_log" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "mercury_user_id" varchar(255) NOT NULL
          REFERENCES "mercury_user" ("mercury_user_id") ON DELETE CASCADE,
        "event_type" varchar(10) NOT NULL CHECK ("event_type" IN ('login', 'access')),
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_account_access_log_user_created"
      ON "account_access_log" ("mercury_user_id", "created_at")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "account_access_log"`);
  }
}
