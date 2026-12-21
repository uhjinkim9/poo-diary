import { GOAL_MODES, type GoalMode } from "@poo-diary/shared";
import { IsIn } from "class-validator";

export class UpdateProfileDto {
  @IsIn(GOAL_MODES)
  goalMode!: GoalMode;
}
