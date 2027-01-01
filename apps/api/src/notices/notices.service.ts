import {BadRequestException, Injectable, NotFoundException} from "@nestjs/common";
import {InjectRepository} from "@nestjs/typeorm";
import {Repository} from "typeorm";
import type {CreateNoticeDto} from "./dto/create-notice.dto";
import type {UpdateNoticeDto} from "./dto/update-notice.dto";
import {
  NOTICE_BODY_MAX,
  NOTICE_HIDE_DAY_MS,
  NOTICE_HIDE_WEEK_MS,
  NOTICE_TITLE_MAX,
  checkNoticeCta,
  checkNoticePeriod,
  isAllowedThumbnailUrl,
  isDismissalActive,
  isNoticeInPeriod,
  type NoticeDismissMode,
} from "./notice-validation";
import {PopupNoticeDismissalEntity} from "./popup-notice-dismissal.entity";
import {PopupNoticeEntity} from "./popup-notice.entity";

/** 일반 사용자에게 내려주는 팝업 공지. */
export type PopupNoticeView = {
  id: string;
  title: string;
  body: string;
  thumbnailUrl: string | null;
  startsAt: string;
  endsAt: string;
  allowHideDay: boolean;
  allowHideWeek: boolean;
  priority: number;
  ctaLabel: string | null;
  ctaUrl: string | null;
};

/** 어드민 콘솔에서 보는 팝업 공지(활성 여부·시각 포함). */
export type AdminPopupNoticeView = PopupNoticeView & {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DismissNoticeResult = {
  noticeId: string;
  mode: NoticeDismissMode;
  /** null이면 영구히 다시 보지 않는다. */
  dismissedUntil: string | null;
};

const PATCH_FIELDS: readonly (keyof UpdateNoticeDto)[] = [
  "title",
  "body",
  "thumbnailUrl",
  "startsAt",
  "endsAt",
  "allowHideDay",
  "allowHideWeek",
  "isActive",
  "priority",
  "ctaLabel",
  "ctaUrl",
];

function toView(entity: PopupNoticeEntity): PopupNoticeView {
  return {
    id: entity.id,
    title: entity.title,
    body: entity.body,
    thumbnailUrl: entity.thumbnailUrl ?? null,
    startsAt: entity.startsAt.toISOString(),
    endsAt: entity.endsAt.toISOString(),
    allowHideDay: entity.allowHideDay,
    allowHideWeek: entity.allowHideWeek,
    priority: entity.priority,
    ctaLabel: entity.ctaLabel ?? null,
    ctaUrl: entity.ctaUrl ?? null,
  };
}

function toAdminView(entity: PopupNoticeEntity): AdminPopupNoticeView {
  return {
    ...toView(entity),
    isActive: entity.isActive,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

function toDismissResult(
  entity: PopupNoticeDismissalEntity,
): DismissNoticeResult {
  return {
    noticeId: entity.noticeId,
    mode: entity.mode,
    dismissedUntil: entity.dismissedUntil
      ? entity.dismissedUntil.toISOString()
      : null,
  };
}

/** 우선순위 내림차순, 같으면 최신 등록 순. */
function byPriority(a: PopupNoticeEntity, b: PopupNoticeEntity): number {
  return (
    b.priority - a.priority ||
    b.createdAt.getTime() - a.createdAt.getTime() ||
    b.id.localeCompare(a.id)
  );
}

function normalizeTitle(value: string): string {
  const title = value.trim();
  if (!title) throw new BadRequestException("공지 제목을 입력해 주세요.");
  if (title.length > NOTICE_TITLE_MAX)
    throw new BadRequestException(
      `공지 제목은 ${NOTICE_TITLE_MAX}자 이하로 입력해 주세요.`,
    );
  return title;
}

function normalizeBody(value: string): string {
  // 줄바꿈은 그대로 두고 앞뒤 공백(빈 줄)만 정리한다.
  const body = value.replace(/\r\n/g, "\n").trim();
  if (!body) throw new BadRequestException("공지 본문을 입력해 주세요.");
  if (body.length > NOTICE_BODY_MAX)
    throw new BadRequestException(
      `공지 본문은 ${NOTICE_BODY_MAX}자 이하로 입력해 주세요.`,
    );
  return body;
}

function assertThumbnail(value: string | null): string | null {
  if (value === null) return null;
  if (!isAllowedThumbnailUrl(value))
    throw new BadRequestException(
      "썸네일은 https:// 이미지 주소 또는 500KB 이하의 png·jpeg·webp·gif 이미지만 쓸 수 있어요.",
    );
  return value;
}

@Injectable()
export class NoticesService {
  constructor(
    @InjectRepository(PopupNoticeEntity)
    private readonly notices: Repository<PopupNoticeEntity>,
    @InjectRepository(PopupNoticeDismissalEntity)
    private readonly dismissals: Repository<PopupNoticeDismissalEntity>,
  ) {}

  /**
   * 홈(/)에 띄울 수 있는 공지 목록.
   * 활성(isActive)이고 노출 기간 안이며, 이 사용자가 영구히 닫지 않았고
   * 기간 숨김도 아직 끝나지 않은 공지만 우선순위 순으로 돌려준다.
   */
  async listActive(
    userId: string,
    now: Date = new Date(),
  ): Promise<PopupNoticeView[]> {
    const [rows, dismissals] = await Promise.all([
      this.notices.find({where: {isActive: true}}),
      this.dismissals.find({where: {userId}}),
    ]);
    const dismissedByNotice = new Map(
      dismissals.map((row) => [row.noticeId, row] as const),
    );
    return rows
      .filter((notice) => isNoticeInPeriod(notice, now))
      .filter((notice) => {
        const dismissal = dismissedByNotice.get(notice.id);
        return !dismissal || !isDismissalActive(dismissal, now);
      })
      .sort(byPriority)
      .map(toView);
  }

  /**
   * 공지 닫기.
   * - 일회용 공지(allowHideDay·allowHideWeek 모두 false): `once`만 허용, dismissedUntil=NULL(영구).
   * - 기간 숨김을 허용한 공지: `day`(24시간) / `week`(7일)만 허용.
   *   체크박스 없이 닫기만 누른 경우는 서버에 남기지 않고 화면에서만 닫는다(웹에서 처리).
   */
  async dismiss(
    userId: string,
    noticeId: string,
    mode: NoticeDismissMode,
    now: Date = new Date(),
  ): Promise<DismissNoticeResult> {
    const notice = await this.notices.findOne({where: {id: noticeId}});
    if (!notice) throw new NotFoundException("공지를 찾을 수 없어요.");

    const oneTime = !notice.allowHideDay && !notice.allowHideWeek;
    let dismissedUntil: Date | null;
    if (mode === "once") {
      if (!oneTime)
        throw new BadRequestException(
          "일회용 공지에서만 닫기만으로 다시 보지 않게 할 수 있어요. 숨김 기간을 선택해 주세요.",
        );
      dismissedUntil = null;
    } else if (mode === "day") {
      if (!notice.allowHideDay)
        throw new BadRequestException(
          "이 공지에는 '하루 동안 보지 않기' 옵션이 없어요.",
        );
      dismissedUntil = new Date(now.getTime() + NOTICE_HIDE_DAY_MS);
    } else if (mode === "week") {
      if (!notice.allowHideWeek)
        throw new BadRequestException(
          "이 공지에는 '일주일 동안 보지 않기' 옵션이 없어요.",
        );
      dismissedUntil = new Date(now.getTime() + NOTICE_HIDE_WEEK_MS);
    } else {
      throw new BadRequestException("닫기 방식이 올바르지 않아요.");
    }

    const existing = await this.dismissals.findOne({where: {noticeId, userId}});
    if (existing && existing.dismissedUntil === null) {
      // 이미 영구히 닫은 공지는 더 짧은 숨김 기간으로 덮어쓰지 않는다.
      return toDismissResult(existing);
    }
    const row = existing ?? this.dismissals.create({noticeId, userId});
    row.mode = mode;
    row.dismissedUntil = dismissedUntil;
    row.dismissedAt = now;
    const saved = await this.dismissals.save(row);
    return toDismissResult(saved);
  }

  /** 어드민 목록: 기간·활성 여부와 무관하게 모든 공지를 우선순위 순으로. */
  async listAll(): Promise<AdminPopupNoticeView[]> {
    const rows = await this.notices.find();
    return [...rows].sort(byPriority).map(toAdminView);
  }

  async create(dto: CreateNoticeDto): Promise<AdminPopupNoticeView> {
    const title = normalizeTitle(dto.title);
    const body = normalizeBody(dto.body);
    const thumbnailUrl = assertThumbnail(dto.thumbnailUrl ?? null);
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    const periodError = checkNoticePeriod(startsAt, endsAt);
    if (periodError) throw new BadRequestException(periodError);
    const cta = checkNoticeCta(dto.ctaLabel ?? null, dto.ctaUrl ?? null);
    if (!cta.ok) throw new BadRequestException(cta.message);

    const entity = this.notices.create({
      title,
      body,
      thumbnailUrl,
      startsAt,
      endsAt,
      allowHideDay: dto.allowHideDay ?? true,
      allowHideWeek: dto.allowHideWeek ?? true,
      isActive: dto.isActive ?? true,
      priority: dto.priority ?? 0,
      ctaLabel: cta.ctaLabel,
      ctaUrl: cta.ctaUrl,
    });
    return toAdminView(await this.notices.save(entity));
  }

  async update(
    id: string,
    dto: UpdateNoticeDto,
  ): Promise<AdminPopupNoticeView> {
    const notice = await this.notices.findOne({where: {id}});
    if (!notice) throw new NotFoundException("공지를 찾을 수 없어요.");
    if (!PATCH_FIELDS.some((field) => dto[field] !== undefined))
      throw new BadRequestException("변경할 항목이 없어요.");

    if (dto.title !== undefined) notice.title = normalizeTitle(dto.title);
    if (dto.body !== undefined) notice.body = normalizeBody(dto.body);
    if (dto.thumbnailUrl !== undefined)
      notice.thumbnailUrl = assertThumbnail(dto.thumbnailUrl);
    if (dto.startsAt !== undefined) notice.startsAt = new Date(dto.startsAt);
    if (dto.endsAt !== undefined) notice.endsAt = new Date(dto.endsAt);
    if (dto.allowHideDay !== undefined) notice.allowHideDay = dto.allowHideDay;
    if (dto.allowHideWeek !== undefined)
      notice.allowHideWeek = dto.allowHideWeek;
    if (dto.isActive !== undefined) notice.isActive = dto.isActive;
    if (dto.priority !== undefined) notice.priority = dto.priority;

    // CTA는 한쪽만 바꾸더라도 기존 값과 합친 결과가 유효해야 한다.
    const cta = checkNoticeCta(
      dto.ctaLabel !== undefined ? dto.ctaLabel : notice.ctaLabel,
      dto.ctaUrl !== undefined ? dto.ctaUrl : notice.ctaUrl,
    );
    if (!cta.ok) throw new BadRequestException(cta.message);
    notice.ctaLabel = cta.ctaLabel;
    notice.ctaUrl = cta.ctaUrl;

    const periodError = checkNoticePeriod(notice.startsAt, notice.endsAt);
    if (periodError) throw new BadRequestException(periodError);

    return toAdminView(await this.notices.save(notice));
  }

  async remove(id: string): Promise<void> {
    const result = await this.notices.delete({id});
    if (!result.affected) throw new NotFoundException("공지를 찾을 수 없어요.");
  }
}
