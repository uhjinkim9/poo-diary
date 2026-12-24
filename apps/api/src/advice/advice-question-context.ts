import type {GoalMode} from "@poo-diary/shared";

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

export interface QuestionContext {
  goalMode: GoalMode;
  summary: QuestionSummary;
  measurements: QuestionMeasurement[];
}
