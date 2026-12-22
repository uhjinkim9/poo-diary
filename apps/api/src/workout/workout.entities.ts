import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import type {WorkoutKind} from "@poo-diary/shared";
@Entity("workout_session")
export class WorkoutSessionEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({type: "varchar", length: 36, nullable: true}) userId!: string | null;
  @Column({type: "varchar", length: 255, nullable: true}) mercuryUserId!:
    | string
    | null;
  @Column({type: "date"}) workoutDate!: string;
  @Column({type: "varchar", length: 20}) kind!: WorkoutKind;
  @Column({type: "simple-json", default: "[]"}) bodyParts!: string[];
  @Column({type: "varchar", length: 500, nullable: true}) note!: string | null;
  @Column({type: "varchar", length: 100, nullable: true}) gymName!:
    | string
    | null;
  @Column({type: "decimal", precision: 7, scale: 2, nullable: true})
  runningDistanceKm!: string | null;
  @Column({type: "varchar", length: 20, nullable: true}) runningPace!:
    | string
    | null;
  @Column({type: "smallint", nullable: true}) runningCadence!: number | null;
  @Column({type: "smallint", nullable: true}) volleyballDurationMinutes!: number | null;
  @Column({type: "varchar", length: 100, nullable: true}) volleyballScore!: string | null;
  @Column({type: "varchar", length: 50, nullable: true}) volleyballPosition!: string | null;
  @CreateDateColumn({type: "timestamptz"}) createdAt!: Date;
  @UpdateDateColumn({type: "timestamptz"}) updatedAt!: Date;
}
@Entity("strength_set")
export class StrengthSetEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({type: "uuid"}) sessionId!: string;
  @Column({type: "varchar", length: 100}) exercise!: string;
  @Column({type: "smallint"}) setNumber!: number;
  @Column({type: "decimal", precision: 7, scale: 2, nullable: true}) weightKg!:
    | string
    | null;
  @Column({type: "smallint"}) reps!: number;
}
@Entity("climbing_result")
export class ClimbingResultEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({type: "uuid"}) sessionId!: string;
  @Column({type: "smallint"}) level!: number;
  @Column({type: "smallint"}) successCount!: number;
}
@Entity("cardio_record")
export class CardioRecordEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({type: "uuid"}) sessionId!: string;
  @Column({type: "smallint", default: 0}) position!: number;
  @Column({type: "varchar", length: 20}) machine!:
    | "treadmill"
    | "cycle"
    | "elliptical"
    | "stepper";
  @Column({type: "smallint", nullable: true}) durationMinutes!: number | null;
  @Column({type: "smallint", nullable: true}) durationSeconds!: number | null;
  @Column({type: "smallint", nullable: true}) calories!: number | null;
  @Column({type: "decimal", precision: 5, scale: 2, nullable: true}) speedKmh!:
    | string
    | null;
  @Column({type: "decimal", precision: 5, scale: 2, nullable: true})
  inclinePercent!: string | null;
  @Column({type: "decimal", precision: 7, scale: 2, nullable: true})
  distanceKm!: string | null;
  @Column({type: "smallint", nullable: true}) level!: number | null;
  @Column({type: "smallint", nullable: true}) cadenceRpm!: number | null;
  @Column({type: "integer", nullable: true}) steps!: number | null;
}
