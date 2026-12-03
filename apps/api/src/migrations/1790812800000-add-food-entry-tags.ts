import { MigrationInterface, QueryRunner } from "typeorm";

/** 기존 배변 기록의 식품 태그를 독립 식단 기록으로 보존한다. */
export class AddFoodEntryTags1790812800000 implements MigrationInterface {
  name = "AddFoodEntryTags1790812800000";

  async up(q: QueryRunner) {
    await q.query(`ALTER TABLE "food_entry" ADD COLUMN IF NOT EXISTS "tags" jsonb NOT NULL DEFAULT '[]'::jsonb`);
    await q.query(`ALTER TABLE "food_entry" ADD COLUMN IF NOT EXISTS "sourceDiaryEntryId" uuid NULL`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS "idx_food_entry_source_diary" ON "food_entry" ("sourceDiaryEntryId") WHERE "sourceDiaryEntryId" IS NOT NULL`);
    await q.query(`
      INSERT INTO "food_entry" ("menu", "tags", "userId", "mercuryUserId", "recordedAt", "sourceDiaryEntryId")
      SELECT
        '기존 식단 태그',
        d."foods"::jsonb,
        d."userId",
        d."mercuryUserId",
        d."recordedAt",
        d."id"
      FROM "diary_entry" d
      WHERE d."foods" IS NOT NULL
        AND btrim(d."foods") <> ''
        AND jsonb_array_length(d."foods"::jsonb) > 0
      ON CONFLICT ("sourceDiaryEntryId") WHERE "sourceDiaryEntryId" IS NOT NULL DO NOTHING
    `);
  }

  async down(q: QueryRunner) {
    await q.query(`DROP INDEX IF EXISTS "idx_food_entry_source_diary"`);
    await q.query(`ALTER TABLE "food_entry" DROP COLUMN IF EXISTS "sourceDiaryEntryId"`);
    await q.query(`ALTER TABLE "food_entry" DROP COLUMN IF EXISTS "tags"`);
  }
}
