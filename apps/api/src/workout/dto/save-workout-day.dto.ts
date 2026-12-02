import { Type } from "class-transformer";
import { IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";
class StrengthSetDto { @IsIn(["어진", "민주"]) person!: string; @IsString() @MaxLength(100) exercise!: string; @IsInt() @Min(1) setNumber!: number; @IsOptional() @IsInt() @Min(0) weightKg?: number | null; @IsInt() @Min(1) @Max(999) reps!: number; }
class ClimbingResultDto { @IsInt() @Min(1) @Max(10) level!: number; @IsInt() @Min(0) @Max(999) successCount!: number; }
class WorkoutSessionDto { @IsIn(["strength", "climbing", "other"]) kind!: string; @IsOptional() @IsArray() @IsIn(["가슴", "어깨", "등", "엉덩이", "허벅지"], { each: true }) bodyParts?: string[]; @IsOptional() @IsString() @MaxLength(500) note?: string; @IsOptional() @ValidateNested({ each: true }) @Type(() => StrengthSetDto) strengthSets?: StrengthSetDto[]; @IsOptional() @ValidateNested({ each: true }) @Type(() => ClimbingResultDto) climbingResults?: ClimbingResultDto[]; }
export class SaveWorkoutDayDto { @IsArray() @ValidateNested({ each: true }) @Type(() => WorkoutSessionDto) sessions!: WorkoutSessionDto[]; }
