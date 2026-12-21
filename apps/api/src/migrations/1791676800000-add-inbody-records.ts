import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddInBodyRecords1791676800000 implements MigrationInterface {
  name = "AddInBodyRecords1791676800000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "inbody_record" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" varchar(255) NOT NULL REFERENCES "mercury_user" ("mercury_user_id") ON DELETE CASCADE,
        "measuredAt" timestamptz NOT NULL,
        "device" varchar(200),
        "weightKg" double precision,
        "skeletalMuscleKg" double precision,
        "bodyFatKg" double precision,
        "bmi" double precision,
        "bodyFatPercent" double precision,
        "bmrKcal" double precision,
        "score" double precision,
        "waistHipRatio" double precision,
        "visceralFatLevel" double precision,
        "totalBodyWaterL" double precision,
        "proteinKg" double precision,
        "mineralKg" double precision
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_inbody_record_user_measured_at"
      ON "inbody_record" ("userId", "measuredAt")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "inbody_record"');
  }
}
