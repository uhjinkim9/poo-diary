import {
  GENDERS,
  GOAL_MODES,
  HEIGHT_CM_MAX,
  HEIGHT_CM_MIN,
  type Gender,
  type GoalMode,
} from "@poo-diary/shared";
import {IsBoolean, IsIn, IsNumber, Max, Min, ValidateIf} from "class-validator";

export class UpdateProfileDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(GOAL_MODES)
  goalMode?: GoalMode;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  cycleEnabled?: boolean;

  /** null을 보내면 입력된 키를 지운다. */
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsNumber({allowNaN: false, allowInfinity: false})
  @Min(HEIGHT_CM_MIN)
  @Max(HEIGHT_CM_MAX)
  heightCm?: number | null;

  /** null을 보내면 입력된 성별을 지운다. */
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsIn(GENDERS)
  gender?: Gender | null;
}
