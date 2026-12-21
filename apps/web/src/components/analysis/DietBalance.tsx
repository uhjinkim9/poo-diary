import { FOOD_TAG_META, type DietReport } from "@poo-diary/shared";

export function DietBalance({
  balance,
  totalMeals,
  taggedMeals,
  tagOnlyRecords,
}: Pick<DietReport, "balance" | "totalMeals" | "taggedMeals" | "tagOnlyRecords">) {
  return (
    <section className="card mb-5 p-5" aria-labelledby="diet-balance-title">
      <h2 id="diet-balance-title" className="text-sm font-black text-amber-900">
        🥗 식단 밸런스
      </h2>
      {totalMeals === 0 ? (
        <p className="mt-3 rounded-2xl bg-gray-50 p-3 text-xs text-gray-600">
          이 기간에 메뉴가 기록된 식사가 없어요.
        </p>
      ) : (
        <>
          <p className="mt-1 text-xs text-gray-600">
            기록된 {totalMeals}끼 중 각 식품군이 포함된 비율이에요. 같은 식품군은 한 끼에 한 번만 세요.
          </p>
          <ul className="mt-4 space-y-3">
            {balance.map((item) => {
              const percent = Math.round(item.rate * 100);
              const barColor = item.positive
                ? "bg-emerald-400"
                : item.rate >= 0.25
                  ? "bg-rose-400"
                  : "bg-amber-300";
              return (
                <li key={item.key}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-amber-900">
                      {item.emoji} {item.label}
                    </span>
                    <span className="shrink-0 text-gray-600">
                      {item.mealCount}끼 · <b className="text-amber-800">{percent}%</b>
                    </span>
                  </div>
                  <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${percent}%` }} />
                  </div>
                  {item.tagCounts.length > 0 && (
                    <p className="mt-1 text-[11px] text-gray-500">
                      {item.tagCounts.slice(0, 3)
                        .map(({ tag, count }) => `${FOOD_TAG_META[tag].label} ${count}끼`)
                        .join(" · ")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {taggedMeals < totalMeals && (
            <p className="mt-3 text-[11px] text-gray-600">
              태그가 없는 {totalMeals - taggedMeals}끼도 전체 끼니 수에 포함돼요.
            </p>
          )}
        </>
      )}
      {tagOnlyRecords > 0 && (
        <p className="mt-2 text-[11px] text-gray-600">
          배변에서 옮겨온 태그 전용 기록 {tagOnlyRecords}건은 식사 시각 정보가 없어 집계에서 제외했어요.
        </p>
      )}
    </section>
  );
}
