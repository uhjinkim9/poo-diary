import type { InBodyMeasurement } from "@poo-diary/shared";
import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { MercuryUserEntity } from "../auth/auth.entities";

@Entity("inbody_record")
@Index("uq_inbody_record_user_measured_at", ["userId", "measuredAt"], { unique: true })
export class InBodyRecordEntity implements Omit<InBodyMeasurement, "measuredAt"> {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 255 })
  userId!: string;

  @ManyToOne(() => MercuryUserEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: MercuryUserEntity;

  @Column({ type: "timestamptz" })
  measuredAt!: Date;

  @Column({ type: "varchar", length: 200, nullable: true })
  device!: string | null;

  @Column({ type: "double precision", nullable: true })
  weightKg!: number | null;

  @Column({ type: "double precision", nullable: true })
  skeletalMuscleKg!: number | null;

  @Column({ type: "double precision", nullable: true })
  bodyFatKg!: number | null;

  @Column({ type: "double precision", nullable: true })
  bmi!: number | null;

  @Column({ type: "double precision", nullable: true })
  bodyFatPercent!: number | null;

  @Column({ type: "double precision", nullable: true })
  bmrKcal!: number | null;

  @Column({ type: "double precision", nullable: true })
  score!: number | null;

  @Column({ type: "double precision", nullable: true })
  waistHipRatio!: number | null;

  @Column({ type: "double precision", nullable: true })
  visceralFatLevel!: number | null;

  @Column({ type: "double precision", nullable: true })
  totalBodyWaterL!: number | null;

  @Column({ type: "double precision", nullable: true })
  proteinKg!: number | null;

  @Column({ type: "double precision", nullable: true })
  mineralKg!: number | null;
}
