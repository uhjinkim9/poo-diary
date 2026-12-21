import { GOAL_MODES, type GoalMode } from "@poo-diary/shared";
import { IsBoolean, IsIn, ValidateIf } from "class-validator";

export class UpdateProfileDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(GOAL_MODES)
  goalMode?: GoalMode;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  cycleEnabled?: boolean;
}
