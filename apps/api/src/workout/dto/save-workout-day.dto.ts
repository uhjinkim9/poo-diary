import { Type } from "class-transformer";
import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
class StrengthSetDto {
  @IsString() @MaxLength(100) exercise!: string;
  @IsInt() @Min(1) setNumber!: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) weightKg?:
    | number
    | null;
  @IsInt() @Min(1) @Max(999) reps!: number;
}
class ClimbingResultDto {
  @IsInt() @Min(1) @Max(10) level!: number;
  @IsInt() @Min(0) @Max(999) successCount!: number;
}
class RunningRecordDto {
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) distanceKm?:
    | number
    | null;
  @IsOptional() @IsString() @MaxLength(20) pace?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(999) cadence?: number | null;
}
class VolleyballRecordDto {
  @IsOptional() @IsInt() @Min(1) @Max(1440) durationMinutes?: number | null;
  @IsOptional() @IsString() @MaxLength(100) score?: string | null;
  @IsOptional() @IsString() @MaxLength(50) position?: string | null;
}
class CardioRecordDto {
  @IsIn(["treadmill", "cycle", "elliptical", "stepper"]) machine!: string;
  @IsOptional() @IsInt() @Min(0) @Max(999) durationMinutes?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(59) durationSeconds?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(9999) calories?: number | null;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99)
  speedKmh?: number | null;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99)
  inclinePercent?: number | null;
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999)
  distanceKm?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(99) level?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(999) cadenceRpm?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(99999) steps?: number | null;
}
class WorkoutSessionDto {
  @IsIn([
    "strength",
    "climbing",
    "running",
    "cardio",
    "walking",
    "cycling",
    "swimming",
    "yoga",
    "pilates",
    "ball-sports",
    "volleyball",
    "other",
  ])
  kind!: string;
  @IsOptional()
  @IsArray()
  @IsIn(["가슴", "어깨", "등", "엉덩이", "허벅지"], { each: true })
  bodyParts?: string[];
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsOptional() @IsString() @MaxLength(100) gymName?: string | null;
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => StrengthSetDto)
  strengthSets?: StrengthSetDto[];
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ClimbingResultDto)
  climbingResults?: ClimbingResultDto[];
  @IsOptional()
  @ValidateNested()
  @Type(() => RunningRecordDto)
  running?: RunningRecordDto;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => VolleyballRecordDto)
  volleyball?: VolleyballRecordDto;
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CardioRecordDto)
  cardioRecords?: CardioRecordDto[];
}
export class SaveWorkoutDayDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkoutSessionDto)
  sessions!: WorkoutSessionDto[];
}
