import { IsDateString, IsOptional } from "class-validator";

export class UpdateMenstrualCycleDto {
  @IsOptional() @IsDateString() startedAt?: string;
  @IsOptional() @IsDateString() endedAt?: string | null;
}
