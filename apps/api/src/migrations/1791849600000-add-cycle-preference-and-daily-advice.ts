import type {MigrationInterface, QueryRunner} from "typeorm";

export class AddCyclePreferenceAndDailyAdvice1791849600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "mercury_user" ADD COLUMN "cycleEnabled" boolean NOT NULL DEFAULT true');
    await queryRunner.query(`
      CREATE TABLE "daily_advice" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" varchar(255) NOT NULL REFERENCES "mercury_user" ("mercury_user_id") ON DELETE CASCADE,
        "adviceDate" date NOT NULL,
        "summary" varchar(240) NOT NULL,
        "nutritionAndMeals" jsonb NOT NULL,
        "workoutAndRest" jsonb NOT NULL,
        "gutAndCycleNote" jsonb NOT NULL,
        "rawModel" varchar(100) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE UNIQUE INDEX "uq_daily_advice_user_date" ON "daily_advice" ("userId", "adviceDate")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "daily_advice"');
    await queryRunner.query('ALTER TABLE "mercury_user" DROP COLUMN "cycleEnabled"');
  }
}
