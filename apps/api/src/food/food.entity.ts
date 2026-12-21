import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import type {FoodTag} from "@poo-diary/shared";

@Entity("food_entry")
export class FoodEntryEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({type: "uuid", nullable: true}) mealGroupId!: string | null;
  @Column({type: "varchar", length: 200}) menu!: string;
  @Column({type: "jsonb", default: () => "'[]'::jsonb"}) tags!: FoodTag[];
  @Column({type: "varchar", length: 36, nullable: true}) userId!: string | null;
  @Column({type: "varchar", length: 255, nullable: true}) mercuryUserId!:
    | string
    | null;
  /** 기존 diary_entry에서 이관한 행의 원본. 중복 이관을 막는 용도다. */
  @Column({type: "uuid", nullable: true}) sourceDiaryEntryId!: string | null;
  @Column({type: "timestamptz"}) recordedAt!: Date;
  @CreateDateColumn({type: "timestamptz"}) createdAt!: Date;
  @UpdateDateColumn({type: "timestamptz"}) updatedAt!: Date;
}
