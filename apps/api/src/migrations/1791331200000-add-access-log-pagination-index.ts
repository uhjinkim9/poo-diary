import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddAccessLogPaginationIndex1791331200000 implements MigrationInterface {
  name = "AddAccessLogPaginationIndex1791331200000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX "idx_account_access_log_created_id"
      ON "account_access_log" ("created_at", "id")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_account_access_log_created_id"`);
  }
}
