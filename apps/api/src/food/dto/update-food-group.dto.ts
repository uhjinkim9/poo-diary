import { ArrayNotEmpty, IsArray, IsEnum, IsISO8601, IsOptional, IsString, MaxLength } from "class-validator";
import { FOOD_TAGS } from "@poo-diary/shared";

export class UpdateFoodGroupDto {
  @IsArray() @ArrayNotEmpty() @IsString({ each: true }) @MaxLength(200, { each: true }) menus!: string[];
  @IsOptional() @IsArray() @IsEnum(FOOD_TAGS, { each: true }) tags?: (typeof FOOD_TAGS)[number][];
  @IsOptional() @IsISO8601() recordedAt?: string;
}
