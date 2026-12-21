export const GOAL_MODES = ["loss", "maintain", "gain"] as const;
export type GoalMode = (typeof GOAL_MODES)[number];

export const DEFAULT_GOAL_MODE: GoalMode = "maintain";

export const GOAL_MODE_LABELS: Record<GoalMode, string> = {
  loss: "감량",
  maintain: "유지",
  gain: "증량",
};
