import type {MigrationInterface, QueryRunner} from "typeorm";

export class AddUserBodyProfile1792195200000 implements MigrationInterface {
  name = "AddUserBodyProfile1792195200000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "mercury_user"
      ADD COLUMN "heightCm" double precision,
      ADD COLUMN "gender" varchar(8),
      ADD CONSTRAINT "ck_mercury_user_height_cm" CHECK ("heightCm" IS NULL OR ("heightCm" >= 100 AND "heightCm" <= 250)),
      ADD CONSTRAINT "ck_mercury_user_gender" CHECK ("gender" IS NULL OR "gender" IN ('female', 'male', 'other'))
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "mercury_user"
      DROP CONSTRAINT "ck_mercury_user_gender",
      DROP CONSTRAINT "ck_mercury_user_height_cm",
      DROP COLUMN "gender",
      DROP COLUMN "heightCm"
    `);
  }
}
