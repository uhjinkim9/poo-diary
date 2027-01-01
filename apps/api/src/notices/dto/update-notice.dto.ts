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

/**
 * 어드민 팝업 공지 수정 입력. 보낸 항목만 바꾼다.
 * thumbnailUrl·ctaLabel·ctaUrl은 null을 보내면 지운다.
 */
export class UpdateNoticeDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(NOTICE_TITLE_MAX)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(NOTICE_BODY_MAX)
  body?: string;

  @IsOptional()
  @IsString()
  @MaxLength(NOTICE_THUMBNAIL_URL_MAX)
  @IsNoticeThumbnailUrl()
  thumbnailUrl?: string | null;

  @IsOptional() @IsNoticeTimestamp() startsAt?: string;

  @IsOptional() @IsNoticeTimestamp() endsAt?: string;

  @IsOptional() @IsBoolean() allowHideDay?: boolean;

  @IsOptional() @IsBoolean() allowHideWeek?: boolean;

  @IsOptional() @IsBoolean() isActive?: boolean;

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
