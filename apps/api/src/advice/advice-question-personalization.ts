import type {GoalMode} from "@poo-diary/shared";
import type {QuestionTopic} from "./advice-prompts";

export interface QuestionSummary {
  bowel: number;
  loose: number;
  hard: number;
  pain: number;
  meals: number;
  workouts: number;
  workedOutToday: boolean;
}

export interface QuestionMeasurement {
  weightKg: number | null;
  skeletalMuscleKg: number | null;
  bodyFatKg: number | null;
}

export function personalQuestionAdvice(
  topic: QuestionTopic,
  goal: GoalMode,
  summary: QuestionSummary,
  measurements: QuestionMeasurement[],
) {
  const [latest, previous] = measurements;
  const goalLabel = {loss: "감량", maintain: "유지", gain: "증량"}[goal];
  const metric = {
    loss: {key: "bodyFatKg", label: "체지방량"},
    maintain: {key: "weightKg", label: "체중"},
    gain: {key: "skeletalMuscleKg", label: "골격근량"},
  } as const satisfies Record<GoalMode, {key: keyof QuestionMeasurement; label: string}>;
  const {key, label} = metric[goal];
  const current = latest?.[key];
  const prior = previous?.[key];
  const comparison = current != null && prior != null ? `(${prior}→${current}kg)`
    : current != null ? `(${current}kg)` : "";
  const measurementNote = comparison
    ? `최근 3일 인바디 ${label}${comparison}은 기준으로 남겨 두고 다음에도 비슷한 조건에서 비교해 보세요.`
    : "";

  if (topic === "gut") {
    if (summary.loose || summary.pain) {
      return `최근 7일 묽은 변 ${summary.loose}건, 통증 기록 ${summary.pain}건이 있어 오늘은 속이 편했던 익숙한 메뉴를 고르고 식후 컨디션을 기록해 보세요.`;
    }
    if (summary.hard) {
      return `최근 7일 단단한 변 기록이 ${summary.hard}건 있어 오늘은 식사 사이에 물을 챙겨 마시고 평소와 비교해 보세요.`;
    }
    return `최근 7일 배변 기록 ${summary.bowel}건을 기준으로, 오늘은 배변 시각과 속이 편했는지를 함께 기록해 보세요.`;
  }

  if (topic === "workout") {
    const action = summary.workedOutToday
      ? "오늘 운동은 마무리하고 가볍게 몸을 풀어 보세요"
      : summary.workouts >= 5
        ? "오늘은 강도를 올리기보다 휴식이나 가벼운 산책을 골라 보세요"
        : goal === "gain"
          ? "컨디션이 괜찮다면 익숙한 근력 동작부터 시작해 보세요"
          : "가볍게 움직여 보고 몸이 편한 강도를 골라 보세요";
    return `${goalLabel} 목표로 최근 7일 운동 ${summary.workouts}회를 기록했으니 ${action}.${measurementNote ? ` ${measurementNote}` : ""}`;
  }

  const mealAction = {
    loss: "익숙한 한 끼에 단백질과 채소를 곁들여 포만감을 살펴보세요",
    maintain: "평소 식사 분량을 기준으로 식후 포만감과 컨디션을 함께 적어 보세요",
    gain: "평소 한 끼에 달걀이나 두부처럼 익숙한 단백질 식품을 곁들여 보세요",
  }[goal];
  const action = summary.meals === 0 ? "오늘 먹은 한 끼부터 기록해 보세요" : mealAction;
  return `${goalLabel} 목표로 최근 7일 식사 ${summary.meals}끼를 기록했으니 ${action}.${measurementNote ? ` ${measurementNote}` : ""}`;
}
