import {Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn} from "typeorm";
import type {DailyAdviceContent, DailyAdviceRecordBasis} from "@poo-diary/shared";
import {MercuryUserEntity} from "../auth/auth.entities";

@Entity("daily_advice")
@Index("uq_daily_advice_user_date", ["userId", "adviceDate"], {unique: true})
export class DailyAdviceEntity implements DailyAdviceContent {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({type: "varchar", length: 255})
  userId!: string;

  @ManyToOne(() => MercuryUserEntity, {onDelete: "CASCADE"})
  @JoinColumn({name: "userId"})
  user!: MercuryUserEntity;

  @Column({type: "date"})
  adviceDate!: string;

  @Column({type: "varchar", length: 240})
  summary!: string;

  @Column({type: "jsonb"})
  nutritionAndMeals!: DailyAdviceContent["nutritionAndMeals"];

  @Column({type: "jsonb"})
  workoutAndRest!: DailyAdviceContent["workoutAndRest"];

  @Column({type: "jsonb"})
  gutAndCycleNote!: DailyAdviceContent["gutAndCycleNote"];

  @Column({type: "varchar", length: 100})
  rawModel!: string;

  @Column({type: "jsonb", nullable: true})
  recordBasis!: DailyAdviceRecordBasis | null;

  @CreateDateColumn({type: "timestamptz"})
  createdAt!: Date;
}
