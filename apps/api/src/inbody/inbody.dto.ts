import {Type} from "class-transformer";
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import {INBODY_IMPORT_LIMIT} from "@poo-diary/shared";

export class InBodyMeasurementDto {
  @IsISO8601({strict: true, strictSeparator: true})
  @Matches(
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/,
  )
  measuredAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  device?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  weightKg?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  skeletalMuscleKg?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  bodyFatKg?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  bmi?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  bodyFatPercent?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  bmrKcal?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  score?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  waistHipRatio?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  visceralFatLevel?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalBodyWaterL?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  proteinKg?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  mineralKg?: number | null;
}

export class InBodyBulkDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(INBODY_IMPORT_LIMIT)
  @ValidateNested({each: true})
  @Type(() => InBodyMeasurementDto)
  records!: InBodyMeasurementDto[];
}
