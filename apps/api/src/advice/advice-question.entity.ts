import {Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn} from "typeorm";

@Entity("advice_questions")
@Index(["userId", "questionDate", "createdAt"])
@Index(["questionDate"])
export class AdviceQuestionEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({type: "varchar", length: 255}) userId!: string;
  @Column({type: "date"}) questionDate!: string;
  @Column({type: "text"}) question!: string;
  @Column({type: "text"}) answer!: string;
  @Column({type: "varchar", length: 100}) model!: string;
  @CreateDateColumn({type: "timestamptz"}) createdAt!: Date;
}
