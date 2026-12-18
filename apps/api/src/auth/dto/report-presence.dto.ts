import { IsString, IsTimeZone, MaxLength } from "class-validator";

export class ReportPresenceDto {
  @IsString()
  @MaxLength(100)
  @IsTimeZone()
  timeZone!: string;
}
