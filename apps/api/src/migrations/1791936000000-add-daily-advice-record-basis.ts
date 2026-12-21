import type {MigrationInterface, QueryRunner} from "typeorm";

export class AddDailyAdviceRecordBasis1791936000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "daily_advice" ADD COLUMN "recordBasis" jsonb');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "daily_advice" DROP COLUMN "recordBasis"');
  }
}
