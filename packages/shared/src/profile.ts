import type {GoalMode} from "./goal-mode";

export const GENDERS = ["female", "male", "other"] as const;
export type Gender = (typeof GENDERS)[number];

export const GENDER_LABELS: Record<Gender, string> = {
  female: "여성",
  male: "남성",
  other: "기타",
};

/** 키(cm) 입력이 허용되는 합리적 범위. */
export const HEIGHT_CM_MIN = 100;
export const HEIGHT_CM_MAX = 250;

export interface BodyProfile {
  heightCm: number | null;
  gender: Gender | null;
}

export interface ProfilePreferences extends BodyProfile {
  goalMode: GoalMode;
  cycleEnabled: boolean;
}
