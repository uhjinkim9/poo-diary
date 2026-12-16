import type { FoodTag } from "./diary.types";

/**
 * 식단 밸런스 묶음. FOOD_TAG_META의 태그를 다이어트 관점의 큰 분류로 묶어
 * "무엇이 부족하고 무엇이 잦은지"를 한눈에 보여주는 데 쓴다.
 */
export type DietBalanceGroupKey =
  | "protein"
  | "vegetable"
  | "carb"
  | "processed"
  | "sweets"
  | "alcohol"
  | "caffeine";

export interface DietBalanceGroupMeta {
  key: DietBalanceGroupKey;
  label: string;
  emoji: string;
  tags: readonly FoodTag[];
  /** 비율이 높을수록 좋은 묶음인지. 경고 문구 방향을 정할 때 쓴다. */
  positive: boolean;
}

/** 같은 시각에 기록된 식단 행을 한 끼로 묶은 단위. */
export interface DietMeal {
  /** 대표 기록 시각(ISO). */
  recordedAt: string;
  /** 한국 시간 기준 시(hour). */
  hour: number;
  /** 한국 시간 기준 날짜(YYYY-MM-DD). */
  dateKey: string;
  menus: string[];
  tags: FoodTag[];
  isLateNight: boolean;
}

export interface LateNightSummary {
  /** 기간 내 야식(기본 22시~새벽 4시) 끼니 수. */
  count: number;
  /** 기간 내 메뉴가 기록된 전체 끼니 수. */
  totalMeals: number;
  /** count / totalMeals (0~1). 끼니가 없으면 0. */
  rate: number;
  /** 야식이 있던 날 수. */
  dayCount: number;
  /** 최근 야식 기록(최신순). */
  recent: DietMeal[];
  /** 야식으로 보는 시간대. UI 안내 문구에 그대로 쓴다. */
  windowStartHour: number;
  windowEndHour: number;
}

export interface DietBalanceItem extends Omit<DietBalanceGroupMeta, "tags"> {
  /** 이 묶음의 태그가 하나라도 붙은 끼니 수. */
  mealCount: number;
  /** mealCount / 전체 끼니 수 (0~1). */
  rate: number;
  /** 이 묶음에 속한 태그별 끼니 수(많은 순). */
  tagCounts: Array<{ tag: FoodTag; count: number }>;
}

export interface WorkoutWeeklyVolume {
  /** 그 주 월요일(한국 날짜, YYYY-MM-DD). */
  weekStart: string;
  volumeKg: number;
  workoutDays: number;
  setCount: number;
}

export interface WorkoutExerciseVolume {
  exercise: string;
  volumeKg: number;
  setCount: number;
}

export interface WorkoutVolumeReport {
  workoutDays: number;
  sessions: number;
  setCount: number;
  /** 근력 세트의 무게×횟수 합(kg). 맨몸 세트는 볼륨에 넣지 않는다. */
  volumeKg: number;
  repCount: number;
  /** 오래된 주 → 최근 주 순. */
  weekly: WorkoutWeeklyVolume[];
  /** 볼륨이 큰 운동부터. */
  topExercises: WorkoutExerciseVolume[];
}

export type DietReportTone = "warn" | "info" | "good";

export interface DietReportWarning {
  tone: DietReportTone;
  emoji: string;
  title: string;
  message: string;
}

export interface DietReport {
  totalMeals: number;
  /** 태그가 하나라도 붙은 끼니 수. */
  taggedMeals: number;
  /** 메뉴 없이 태그만 남은 기록(기존 배변 기록에서 옮겨온 행) 수. */
  tagOnlyRecords: number;
  lateNight: LateNightSummary;
  balance: DietBalanceItem[];
  workout: WorkoutVolumeReport;
  warnings: DietReportWarning[];
}

export interface BuildDietReportOptions {
  /** 야식으로 볼 시작 시각(한국 시간, 포함). 기본 22시. */
  lateNightStartHour?: number;
  /** 야식으로 볼 끝 시각(한국 시간, 미포함). 기본 4시. */
  lateNightEndHour?: number;
  /** 최근 야식 기록 개수. 기본 5. */
  recentLateNightLimit?: number;
  /** 밸런스 경고를 내기 위한 최소 태그 끼니 수. 기본 3. */
  minTaggedMealsForWarnings?: number;
}
