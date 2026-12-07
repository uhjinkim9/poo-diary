import { MigrationInterface, QueryRunner } from "typeorm";

export class AddFoodMealGroups1790985600000 implements MigrationInterface {
  name = "AddFoodMealGroups1790985600000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`ALTER TABLE "food_entry" ADD COLUMN IF NOT EXISTS "mealGroupId" uuid NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_food_entry_owner_group" ON "food_entry" ("mercuryUserId", "userId", "mealGroupId")`);
    await queryRunner.query(`
      WITH groups AS (
        SELECT DISTINCT ON ("userId", "mercuryUserId", "recordedAt", "tags")
          "userId", "mercuryUserId", "recordedAt", "tags", gen_random_uuid() AS "groupId"
        FROM "food_entry"
        WHERE "menu" <> '기존 식단 태그'
        ORDER BY "userId", "mercuryUserId", "recordedAt", "tags", "createdAt"
      )
      UPDATE "food_entry" AS entry
      SET "mealGroupId" = groups."groupId"
      FROM groups
      WHERE entry."menu" <> '기존 식단 태그'
        AND entry."userId" IS NOT DISTINCT FROM groups."userId"
        AND entry."mercuryUserId" IS NOT DISTINCT FROM groups."mercuryUserId"
        AND entry."recordedAt" = groups."recordedAt"
        AND entry."tags" = groups."tags"
    `);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_food_entry_owner_group"`);
    await queryRunner.query(`ALTER TABLE "food_entry" DROP COLUMN IF EXISTS "mealGroupId"`);
  }
}
