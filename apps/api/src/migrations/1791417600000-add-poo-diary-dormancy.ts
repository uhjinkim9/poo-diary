import type { MigrationInterface, QueryRunner } from "typeorm";

/** Poo Diary 자체 휴면 상태와 로그 보존용 마지막 실제 접속 시각. */
export class AddPooDiaryDormancy1791417600000 implements MigrationInterface {
  name = "AddPooDiaryDormancy1791417600000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "mercury_user" ADD COLUMN IF NOT EXISTS "lastAccessedAt" timestamptz NULL`);
    await queryRunner.query(`ALTER TABLE "mercury_user" ADD COLUMN IF NOT EXISTS "accountStatus" varchar(10) NOT NULL DEFAULT 'ACTIVE'`);
    await queryRunner.query(`ALTER TABLE "mercury_user" ADD COLUMN IF NOT EXISTS "dormantAt" timestamptz NULL`);
    await queryRunner.query(`ALTER TABLE "mercury_user" DROP CONSTRAINT IF EXISTS "chk_mercury_user_account_status"`);
    await queryRunner.query(`ALTER TABLE "mercury_user" ADD CONSTRAINT "chk_mercury_user_account_status" CHECK ("accountStatus" IN ('ACTIVE', 'DORMANT'))`);
    await queryRunner.query(`ALTER TABLE "oidc_auth_transaction" ADD COLUMN IF NOT EXISTS "purpose" varchar(20) NOT NULL DEFAULT 'login'`);
    // 기존에 이미 수집된 실제 접속 로그만 요약값으로 옮긴다. 로그가 없는 계정은 NULL로 남긴다.
    await queryRunner.query(`UPDATE "mercury_user" user_row SET "lastAccessedAt" = latest.last_accessed_at FROM (SELECT mercury_user_id, MAX(created_at) AS last_accessed_at FROM account_access_log GROUP BY mercury_user_id) latest WHERE user_row.mercury_user_id = latest.mercury_user_id AND (user_row."lastAccessedAt" IS NULL OR user_row."lastAccessedAt" < latest.last_accessed_at)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_mercury_user_dormancy" ON "mercury_user" ("accountStatus", "lastAccessedAt") WHERE "lastAccessedAt" IS NOT NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_mercury_user_dormancy"`);
    await queryRunner.query(`ALTER TABLE "oidc_auth_transaction" DROP COLUMN IF EXISTS "purpose"`);
    await queryRunner.query(`ALTER TABLE "mercury_user" DROP CONSTRAINT IF EXISTS "chk_mercury_user_account_status"`);
    await queryRunner.query(`ALTER TABLE "mercury_user" DROP COLUMN IF EXISTS "dormantAt"`);
    await queryRunner.query(`ALTER TABLE "mercury_user" DROP COLUMN IF EXISTS "accountStatus"`);
    await queryRunner.query(`ALTER TABLE "mercury_user" DROP COLUMN IF EXISTS "lastAccessedAt"`);
  }
}
