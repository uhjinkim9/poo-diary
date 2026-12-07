import { MigrationInterface, QueryRunner } from "typeorm";

export class SplitFoodEntryMenus1790899200000 implements MigrationInterface {
  name = "SplitFoodEntryMenus1790899200000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`
      INSERT INTO "food_entry" ("menu", "tags", "userId", "mercuryUserId", "sourceDiaryEntryId", "recordedAt", "createdAt", "updatedAt")
      SELECT btrim(part), source."tags", source."userId", source."mercuryUserId", source."sourceDiaryEntryId", source."recordedAt", source."createdAt", source."updatedAt"
      FROM "food_entry" AS source
      CROSS JOIN LATERAL regexp_split_to_table(source."menu", '[,，]') AS part
      WHERE source."menu" ~ '[,，]' AND btrim(part) <> ''
    `);
    await queryRunner.query(`DELETE FROM "food_entry" WHERE "menu" ~ '[,，]'`);
  }

  async down() {
    // 여러 메뉴를 하나의 문장으로 되돌리면 수정 이력과 개별 태그를 잃게 되어 되돌리지 않습니다.
  }
}
