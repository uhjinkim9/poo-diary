import {ApiProperty} from "@nestjs/swagger";
import {IsDateString} from "class-validator";

export class CreateMenstrualCycleDto {
  @ApiProperty({description: "월경 시작일 (YYYY-MM-DD)"})
  @IsDateString()
  startedAt!: string;
}
