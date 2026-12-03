import { IsArray, IsEnum, IsISO8601, IsOptional, IsString, MaxLength } from "class-validator";

const FOOD_TAGS = ["meat", "fish", "dairy", "vegetables", "fruits", "rice", "bread", "noodles", "spicy", "fatty", "caffeine", "alcohol", "processed", "water"] as const;

export class UpdateFoodEntryDto {
  @IsOptional() @IsString() @MaxLength(200) menu?: string;
  @IsOptional() @IsArray() @IsEnum(FOOD_TAGS, { each: true }) tags?: typeof FOOD_TAGS[number][];
  @IsOptional() @IsISO8601() recordedAt?: string;
}
