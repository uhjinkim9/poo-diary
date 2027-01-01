import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import {
  NOTICE_BODY_MAX,
  NOTICE_CTA_LABEL_MAX,
  NOTICE_CTA_URL_MAX,
  NOTICE_PRIORITY_MAX,
  NOTICE_PRIORITY_MIN,
  NOTICE_THUMBNAIL_URL_MAX,
  NOTICE_TITLE_MAX,
} from "../notice-validation";
import {
  IsNoticeCtaUrl,
  IsNoticeThumbnailUrl,
  IsNoticeTimestamp,
} from "../notice-validators";

/** 어드민 팝업 공지 생성 입력. */
export class CreateNoticeDto {
  @IsString() @MinLength(1) @MaxLength(NOTICE_TITLE_MAX) title!: string;

  @IsString() @MinLength(1) @MaxLength(NOTICE_BODY_MAX) body!: string;

  /** null/생략이면 썸네일 없음. */
  @IsOptional()
  @IsString()
  @MaxLength(NOTICE_THUMBNAIL_URL_MAX)
  @IsNoticeThumbnailUrl()
  thumbnailUrl?: string | null;

  @IsNoticeTimestamp() startsAt!: string;

  @IsNoticeTimestamp() endsAt!: string;

  /** 생략하면 true(하루 동안 보지 않기 허용). 둘 다 false면 일회용 공지. */
  @IsOptional() @IsBoolean() allowHideDay?: boolean;

  /** 생략하면 true(일주일 동안 보지 않기 허용). */
  @IsOptional() @IsBoolean() allowHideWeek?: boolean;

  /** 생략하면 true(바로 노출 가능). */
  @IsOptional() @IsBoolean() isActive?: boolean;

  /** 클수록 먼저 노출. 생략하면 0. */
  @IsOptional()
  @IsInt()
  @Min(NOTICE_PRIORITY_MIN)
  @Max(NOTICE_PRIORITY_MAX)
  priority?: number;

  @IsOptional()
  @IsString()
  @MaxLength(NOTICE_CTA_LABEL_MAX)
  ctaLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(NOTICE_CTA_URL_MAX)
  @IsNoticeCtaUrl()
  ctaUrl?: string | null;
}
