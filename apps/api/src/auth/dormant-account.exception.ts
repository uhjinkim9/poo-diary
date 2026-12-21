import {ForbiddenException} from "@nestjs/common";

/** 일반 OIDC 로그인만으로 휴면 상태를 되살리지 않도록 구분하는 오류다. */
export class DormantAccountException extends ForbiddenException {
  constructor() {
    super(
      "Poo Diary 계정이 휴면 상태입니다. 별도 휴면 해제 절차가 필요합니다.",
    );
  }
}
