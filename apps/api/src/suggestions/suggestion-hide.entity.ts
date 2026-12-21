import type {SuggestionScope} from "@poo-diary/shared";
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from "typeorm";

/**
 * 자동완성 후보에서 뺀 항목. 식단 기록·운동 기록 자체는 건드리지 않고,
 * 이 표에 있는 항목만 자동완성 목록에서 빠진다.
 */
@Entity("suggestion_hide")
export class SuggestionHideEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;

  @Column({type: "varchar", length: 20}) scope!: SuggestionScope;

  /** 사용자가 보던 원문. 되돌리기·확인용으로 남긴다. */
  @Column({type: "varchar", length: 200}) label!: string;

  /** 대소문자·앞뒤 공백 차이를 없앤 비교용 키. */
  @Column({type: "varchar", length: 200}) labelKey!: string;

  @Column({type: "varchar", length: 36, nullable: true}) userId!: string | null;

  @Column({type: "varchar", length: 255, nullable: true}) mercuryUserId!:
    | string
    | null;

  @CreateDateColumn({type: "timestamptz"}) createdAt!: Date;
}
