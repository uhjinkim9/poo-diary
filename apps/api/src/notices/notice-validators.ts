import {registerDecorator, type ValidationOptions} from "class-validator";
import {
  isAllowedCtaUrl,
  isAllowedThumbnailUrl,
  isNoticeTimestamp,
} from "./notice-validation";

function registerCheck(
  name: string,
  check: (value: unknown) => boolean,
  validationOptions?: ValidationOptions,
) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name,
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {validate: (value: unknown) => check(value)},
    });
  };
}

/** 시간대까지 적힌 ISO 8601 시각만 통과시킨다. */
export function IsNoticeTimestamp(validationOptions?: ValidationOptions) {
  return registerCheck("isNoticeTimestamp", isNoticeTimestamp, validationOptions);
}

/** https 이미지 주소 또는 500KB 이하 image/* data URL만 통과시킨다. */
export function IsNoticeThumbnailUrl(validationOptions?: ValidationOptions) {
  return registerCheck(
    "isNoticeThumbnailUrl",
    isAllowedThumbnailUrl,
    validationOptions,
  );
}

/** `/...` 내부 경로 또는 https:// 주소만 통과시킨다. */
export function IsNoticeCtaUrl(validationOptions?: ValidationOptions) {
  return registerCheck("isNoticeCtaUrl", isAllowedCtaUrl, validationOptions);
}
