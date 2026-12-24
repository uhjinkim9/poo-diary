import type {MigrationInterface, QueryRunner} from "typeorm";

export class AddAdviceQuestions1792108800000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`
      CREATE TABLE "advice_questions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" varchar(255) NOT NULL REFERENCES "mercury_user" ("mercury_user_id") ON DELETE CASCADE,
        "questionDate" date NOT NULL,
        "question" text NOT NULL,
        "answer" text NOT NULL,
        "model" varchar(100) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "idx_advice_questions_user_date" ON "advice_questions" ("userId", "questionDate", "createdAt");
      CREATE INDEX "idx_advice_questions_date" ON "advice_questions" ("questionDate");
      CREATE TABLE "advice_question_gate" (
        "userId" varchar(255) PRIMARY KEY REFERENCES "mercury_user" ("mercury_user_id") ON DELETE CASCADE,
        "token" uuid,
        "busyUntil" timestamptz NOT NULL,
        "lastSuccess" timestamptz
      );
      CREATE TABLE "advice_quota" (
        "scope" text PRIMARY KEY,
        "window" text NOT NULL,
        "used" integer NOT NULL
      );
      CREATE TABLE "advice_gemini_attempt" ("at" timestamptz NOT NULL DEFAULT clock_timestamp())
    `);
  }

  async down(runner: QueryRunner) {
    await runner.query('DROP TABLE "advice_gemini_attempt", "advice_quota", "advice_question_gate", "advice_questions"');
  }
}
