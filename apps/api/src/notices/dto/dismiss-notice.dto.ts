import {IsIn} from "class-validator";
import {
  NOTICE_DISMISS_MODES,
  type NoticeDismissMode,
} from "../notice-validation";

/** 사용자가 팝업 공지를 닫는 방식. */
export class DismissNoticeDto {
  /**
   * - `once`: 일회용 공지(하루/일주일 숨김 옵션이 모두 없는 공지)를 영구히 닫는다.
   * - `day`: 지금부터 24시간 동안 숨긴다(allowHideDay=true인 공지만).
   * - `week`: 지금부터 7일 동안 숨긴다(allowHideWeek=true인 공지만).
   */
  @IsIn(NOTICE_DISMISS_MODES) mode!: NoticeDismissMode;
}
