import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity("food_entry")
export class FoodEntryEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ type: "varchar", length: 200 }) menu!: string;
  @Column({ type: "varchar", length: 36, nullable: true }) userId!: string | null;
  @Column({ type: "varchar", length: 255, nullable: true }) mercuryUserId!: string | null;
  @Column({ type: "timestamptz" }) recordedAt!: Date;
  @CreateDateColumn({ type: "timestamptz" }) createdAt!: Date;
  @UpdateDateColumn({ type: "timestamptz" }) updatedAt!: Date;
}
