import { MigrationInterface, QueryRunner } from "typeorm";
export class AddFoodEntries1790726400000 implements MigrationInterface {
  name = "AddFoodEntries1790726400000";
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE IF NOT EXISTS "food_entry" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "menu" varchar(200) NOT NULL, "userId" varchar(36) NULL, "mercuryUserId" varchar(255) NULL, "recordedAt" timestamptz NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE INDEX IF NOT EXISTS "idx_food_entry_owner_time" ON "food_entry" ("mercuryUserId", "userId", "recordedAt" DESC)`);
    await q.query(`INSERT INTO "food_entry" ("menu", "userId", "mercuryUserId", "recordedAt") SELECT "mealNote", "userId", "mercuryUserId", "recordedAt" FROM "diary_entry" WHERE "mealNote" IS NOT NULL AND btrim("mealNote") <> '' AND NOT EXISTS (SELECT 1 FROM "food_entry" f WHERE f."menu" = "diary_entry"."mealNote" AND f."recordedAt" = "diary_entry"."recordedAt")`);
  }
  async down(q: QueryRunner) { await q.query(`DROP TABLE IF EXISTS "food_entry"`); }
}
