import type { DiaryEntry, FoodTag } from "./diary.types";

/**
 * 일간 분석에서 배변 기록 하나에 연결해 보여줄 한 끼 식단.
 * 같은 시각(분 단위)에 기록된 메뉴들은 한 끼로 묶인다.
 */
export interface BowelLinkedMeal {
  /** 대표 기록 시각(ISO). */
  recordedAt: string;
  /** 한국 시간 기준 시(hour). */
  hour: number;
  /** 한국 시간 기준 날짜(YYYY-MM-DD). */
  dateKey: string;
  /** 그 끼에 기록된 메뉴들(비어 있지 않음). */
  menus: string[];
  tags: FoodTag[];
  /** 식사 기록 시각부터 배변까지 걸린 시간(시간 단위, 소수 1자리). */
  elapsedHours: number;
  /** 사람이 읽는 경과 표기. 예: "14시간 전", "1일 3시간 전". */
  elapsedLabel: string;
  /** 배변한 날보다 앞선 날짜에 먹은 식단인지. 화면에서 날짜를 함께 보여줄 때 쓴다. */
  isPreviousDay: boolean;
}

/** 하루의 배변 기록 하나와, 그 배변에 관여했을 만한 식단들. */
export interface BowelMealLink {
  /** 배변 일지 id. */
  bowelId: string;
  /** 배변 기록 시각(ISO). */
  recordedAt: string;
  /** 브리스톨 유형(1~7). */
  bristolType: number;
  hasPain: boolean;
  memo?: string;
  /**
   * 이 배변 바로 앞에 있었던 실제 배변 시각(ISO).
   * 이 시각 이후에 먹은 식단만 연결하며, 앞선 배변이 없으면 값이 없다.
   */
  previousPooRecordedAt?: string;
  /** 배변까지의 경과가 짧은(가까운) 식단부터. */
  meals: BowelLinkedMeal[];
  /** 연결된 식단의 태그를 등장 횟수 많은 순으로 모은 목록(중복 없음). */
  tags: FoodTag[];
}

export interface BowelMealLinkOptions {
  /** 이 시간 전부터 연결한다. 기본 2시간(배변 직전 식사 제외). */
  minHours?: number;
  /** 이 시간 전까지 연결한다. 기본 72시간. */
  maxHours?: number;
  /**
   * 표시할 배변 목록 밖의 기록까지 포함한 배변 기록 전체.
   * 직전 배변을 찾아 그 이후에 먹은 식단만 연결할 때 쓴다. 주지 않으면 `entries`만 본다.
   */
  history?: DiaryEntry[];
  /**
   * '배변 없음'으로 기록된 날짜(YYYY-MM-DD, 한국 시간).
   * 그 날의 배변 기록은 실제로 남은 기록이더라도 직전 배변으로 치지 않는다.
   */
  noBowelMovementDates?: string[];
}
