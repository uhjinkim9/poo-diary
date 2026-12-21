import type { GoalMode } from "../goal-mode";

type CompositionMetric = "weightKg" | "skeletalMuscleKg" | "bodyFatKg" | "bodyFatPercent";
type CompositionChanges = Record<CompositionMetric, number | null>;

export function isPositiveCompositionChange(goal: GoalMode, metric: CompositionMetric, delta: number | null) {
  if (delta === null) return false;
  if (goal === "gain") return (metric === "weightKg" || metric === "skeletalMuscleKg") && delta > 0;
  if (goal !== "loss") return false;
  if (metric === "skeletalMuscleKg") return delta >= 0;
  return (metric === "bodyFatKg" || metric === "bodyFatPercent") && delta < 0;
}

export function compositionGoalComment(goal: GoalMode, changes: CompositionChanges) {
  if (Object.values(changes).every((delta) => delta === null)) {
    return "비교할 측정값이 쌓이면 체성분 변동을 볼 수 있어요.";
  }
  if (goal === "loss") {
    const fatDecreased = isPositiveCompositionChange(goal, "bodyFatKg", changes.bodyFatKg) ||
      isPositiveCompositionChange(goal, "bodyFatPercent", changes.bodyFatPercent);
    const muscleHeld = isPositiveCompositionChange(goal, "skeletalMuscleKg", changes.skeletalMuscleKg);
    if (fatDecreased && muscleHeld) return "체지방 지표가 내려갔고 골격근량은 유지되거나 늘었어요.";
    if (fatDecreased) return "체지방 지표가 내려갔어요. 골격근량 변화도 함께 살펴보세요.";
    if (muscleHeld) return "골격근량이 유지되거나 늘었어요. 체지방 변화도 함께 살펴보세요.";
    return "감량 목표에서는 체지방 추이와 골격근량 유지를 함께 살펴보세요.";
  }
  if (goal === "gain") {
    const weightGrew = isPositiveCompositionChange(goal, "weightKg", changes.weightKg);
    const muscleGrew = isPositiveCompositionChange(goal, "skeletalMuscleKg", changes.skeletalMuscleKg);
    if (weightGrew && muscleGrew) return "체중과 골격근량이 모두 늘었어요.";
    if (muscleGrew) return "골격근량이 늘었어요. 체중 추이도 함께 살펴보세요.";
    if (weightGrew) return "체중이 늘었어요. 골격근량 추이도 함께 살펴보세요.";
    return "증량 목표에서는 체중과 골격근량 추이를 함께 살펴보세요.";
  }
  return "직전 측정과의 변동 폭을 비교하며 체성분 균형을 살펴보세요.";
}

export function foodGoalComment(goal: GoalMode) {
  if (goal === "gain") return "증량 목표라면 식사량을 충분히 챙기고 끼니마다 단백질 식품을 곁들여 보세요.";
  if (goal === "loss") return "감량 중 근육 유지를 위해 끼니에 단백질 식품을 챙겨 보세요.";
  return "기록한 끼니의 단백질·채소 구성을 비교하며 식사 균형을 살펴보세요.";
}
