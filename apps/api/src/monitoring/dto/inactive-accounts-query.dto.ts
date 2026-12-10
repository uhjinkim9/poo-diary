import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

export class InactiveAccountsQueryDto {
  /** 마지막 실제 접속 이후 경과 일수. 기본 30일이며 365를 주면 1년 미접속 조회다. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3650)
  days?: number;

  /** 응답의 nextCursor를 그대로 전달하는 불투명 커서. */
  @IsOptional()
  @IsString()
  @MaxLength(512)
  after?: string;
}
