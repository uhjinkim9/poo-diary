import type {GoalMode} from "@poo-diary/shared";

export type CompositionMetric =
  | "bodyFatPercent"
  | "bodyFatKg"
  | "skeletalMuscleKg"
  | "weightKg";

export interface CompositionChange {
  weightKg: number | null;
  skeletalMuscleKg: number | null;
  bodyFatKg: number | null;
  bodyFatPercentagePoints: number | null;
}

/**
 * 목표 모드별로 직전 인바디 변화를 해석할 때 먼저 볼 지표 순서.
 * 감량(loss)은 무조건적인 체중 감소가 아니라 체지방률·체지방량을 줄이면서
 * 골격근량을 유지·증가시키는 체성분 균형(재조성)을 기준으로 본다.
 */
export const COMPOSITION_PRIORITY: Record<
  GoalMode,
  readonly CompositionMetric[]
> = {
  loss: ["bodyFatPercent", "bodyFatKg", "skeletalMuscleKg", "weightKg"],
  maintain: ["bodyFatPercent", "bodyFatKg", "skeletalMuscleKg", "weightKg"],
  gain: ["skeletalMuscleKg", "weightKg", "bodyFatPercent", "bodyFatKg"],
};

function changeValue(
  change: CompositionChange,
  metric: CompositionMetric,
): number | null {
  return metric === "bodyFatPercent"
    ? change.bodyFatPercentagePoints
    : change[metric];
}

export interface CompositionFocus {
  /** 목표 모드 우선순위대로, 비교 가능한 변화값이 있는 지표만 담은 목록 */
  priorityMetrics: CompositionMetric[];
  /** 비교 가능한 체지방률·체지방량 변화가 하나도 없는지 */
  bodyFatMetricsMissing: boolean;
}

/**
 * 인바디 변화량을 목표 모드 기준 우선순위로 정리한다.
 * 감량 모드에서 체지방률·체지방량 변화가 비어 있으면 체중만으로 감량 상태를
 * 판단하지 않도록 `bodyFatMetricsMissing`으로 알린다.
 */
export function compositionFocus(
  goalMode: GoalMode,
  change: CompositionChange,
): CompositionFocus {
  const priorityMetrics = COMPOSITION_PRIORITY[goalMode].filter(
    (metric) => changeValue(change, metric) !== null,
  );
  return {
    priorityMetrics,
    bodyFatMetricsMissing:
      !priorityMetrics.includes("bodyFatPercent") &&
      !priorityMetrics.includes("bodyFatKg"),
  };
}
