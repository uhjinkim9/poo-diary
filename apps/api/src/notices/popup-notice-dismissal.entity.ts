import {
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from "typeorm";
import type {NoticeDismissMode} from "./notice-validation";

/**
 * 사용자가 팝업 공지를 닫은 기록.
 * 기기(브라우저)가 아니라 로그인 계정(mercury_user.mercury_user_id)에 저장하므로
 * 기기를 바꿔도 일회용 공지는 다시 뜨지 않고 숨김 기간도 유지된다.
 */
@Entity("popup_notice_dismissal")
@Index("uq_popup_notice_dismissal_notice_user", ["noticeId", "userId"], {
  unique: true,
})
export class PopupNoticeDismissalEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;

  @Column({type: "uuid"}) noticeId!: string;

  /** Keycloak sub(mercury_user.mercury_user_id). */
  @Column({type: "varchar", length: 255}) userId!: string;

  /** 어떤 방식으로 닫았는지 감사용으로 남긴다. */
  @Column({type: "varchar", length: 10}) mode!: NoticeDismissMode;

  /** NULL이면 영구 닫기(일회용 공지). 값이 있으면 그 시각까지 숨긴다. */
  @Column({type: "timestamptz", nullable: true}) dismissedUntil!: Date | null;

  @Column({type: "timestamptz"}) dismissedAt!: Date;
}
