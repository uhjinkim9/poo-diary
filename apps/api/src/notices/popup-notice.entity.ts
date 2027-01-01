import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

/**
 * 홈(/)에 띄우는 팝업 공지.
 * 썸네일은 별도 저장소 없이 https URL 또는 검증을 통과한 data URL을 그대로 보관한다.
 */
@Entity("popup_notice")
export class PopupNoticeEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;

  @Column({type: "varchar", length: 100}) title!: string;

  /** 줄바꿈을 그대로 유지해 표시한다. HTML로 해석하지 않는다. */
  @Column({type: "text"}) body!: string;

  /** https:// 이미지 주소 또는 500KB 이하 image/png|jpeg|webp|gif data URL. */
  @Column({type: "text", nullable: true}) thumbnailUrl!: string | null;

  @Column({type: "timestamptz"}) startsAt!: Date;

  @Column({type: "timestamptz"}) endsAt!: Date;

  /** '하루 동안 보지 않기' 선택 박스를 보여줄지. */
  @Column({type: "boolean", default: true}) allowHideDay!: boolean;

  /** '일주일 동안 보지 않기' 선택 박스를 보여줄지. */
  @Column({type: "boolean", default: true}) allowHideWeek!: boolean;

  /** 꺼두면 기간 안이라도 홈에 뜨지 않는다(임시 내리기·임시 저장). */
  @Column({type: "boolean", default: true}) isActive!: boolean;

  /** 클수록 먼저 노출. 같으면 최신 등록 순. */
  @Column({type: "integer", default: 0}) priority!: number;

  @Column({type: "varchar", length: 30, nullable: true}) ctaLabel!:
    | string
    | null;

  /** `/...` 내부 경로 또는 `https://...` 외부 링크. */
  @Column({type: "varchar", length: 1024, nullable: true}) ctaUrl!:
    | string
    | null;

  @CreateDateColumn({type: "timestamptz"}) createdAt!: Date;

  @UpdateDateColumn({type: "timestamptz"}) updatedAt!: Date;
}
