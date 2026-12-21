import {
  buildDietReport,
  foodGoalComment,
  GOAL_MODE_LABELS,
  type FoodEntry,
  type GoalMode,
} from "@poo-diary/shared";

export function FoodGoalSummary({
  foods,
  previousFoods,
  goalMode,
}: {
  foods: FoodEntry[];
  previousFoods: FoodEntry[];
  goalMode: GoalMode;
}) {
  const current = buildDietReport({foods, workouts: []});
  if (current.totalMeals === 0) return null;

  const previous = buildDietReport({foods: previousFoods, workouts: []});
  const deltaFor = (key: "protein" | "vegetable") => {
    const currentRate =
      current.balance.find((item) => item.key === key)?.rate ?? 0;
    const previousRate =
      previous.balance.find((item) => item.key === key)?.rate ?? 0;
    const percent = Math.round(currentRate * 100);
    const delta =
      previous.totalMeals > 0 ? percent - Math.round(previousRate * 100) : null;
    return {percent, delta};
  };

  return (
    <section className="card mb-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-black text-amber-900">식단 요약</h2>
        <span className="text-xs font-semibold text-amber-800">
          {GOAL_MODE_LABELS[goalMode]}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2">
        {(
          [
            ["protein", "단백질 식품 포함"],
            ["vegetable", "채소·식이섬유 포함"],
          ] as const
        ).map(([key, label]) => {
          const {percent, delta} = deltaFor(key);
          const positive =
            goalMode !== "maintain" &&
            key === "protein" &&
            delta !== null &&
            delta > 0;
          return (
            <div
              key={key}
              className="rounded-xl bg-amber-50 p-2.5"
            >
              <dt className="text-xs font-semibold text-amber-800">{label}</dt>
              <dd className="text-lg font-black text-amber-950">{percent}%</dd>
              {delta !== null && (
                <dd
                  className={`text-xs ${positive ? "font-semibold text-emerald-800" : "text-gray-600"}`}
                >
                  Δ {delta > 0 ? "+" : ""}
                  {delta}%p
                </dd>
              )}
            </div>
          );
        })}
      </dl>
      <p className="mt-2 text-xs text-gray-600">
        기록된 끼니의 식품 태그 기준
        {previous.totalMeals > 0 ? " · Δ 직전 기간 대비" : ""}
      </p>
      <p className="mt-1 text-sm text-amber-950">{foodGoalComment(goalMode)}</p>
    </section>
  );
}
