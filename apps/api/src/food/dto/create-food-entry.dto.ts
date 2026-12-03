import { IsISO8601, IsOptional, IsString, MaxLength } from "class-validator";
export class CreateFoodEntryDto { @IsString() @MaxLength(200) menu!: string; @IsOptional() @IsISO8601() recordedAt?: string; }
