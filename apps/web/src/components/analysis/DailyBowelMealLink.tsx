"use client";

import {useMemo} from "react";
import {
  BOWEL_MEAL_WINDOW,
  FOOD_TAG_META,
  buildBowelMealLinks,
  type DiaryEntry,
  type FoodEntry,
} from "@poo-diary/shared";

const BRISTOL_EMOJIS: Record<number, string> = {
  1: "🪨",
  2: "🟤",
  3: "💪",
  4: "✨",
  5: "💧",
  6: "🌊",
  7: "🚿",
};

function formatBowelTime(recordedAt: string) {
  return new Date(recordedAt).toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMealTime(recordedAt: string) {
  const date = new Date(recordedAt);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  const hour = part("hour") === "24" ? "00" : part("hour");
  return `${part("month")}/${part("day")} ${hour}:${part("minute")}`;
}

/**
 * 일간 분석 전용: 그날의 배변 기록마다 "이 배변 활동에 관여한 식단"을 연결해 보여준다.
 * 주간·월간·전체 분석은 기존 식단 영향 분석(태그별 상관관계)을 그대로 쓴다.
 */
export function DailyBowelMealLink({
  entries,
  foods,
  history,
  noBowelMovement = false,
  noBowelMovementDates,
}: {
  entries: DiaryEntry[];
  foods: FoodEntry[];
  /** 전체 배변 기록. 그날 첫 배변의 직전 배변을 찾는 데 쓴다. */
  history?: DiaryEntry[];
  /** 그날이 '배변 없음'으로 기록된 날인지. 빈 상태 문구에만 쓴다. */
  noBowelMovement?: boolean;
  /** '배변 없음'으로 기록된 날짜 목록. 그 날의 기록은 직전 배변으로 치지 않는다. */
  noBowelMovementDates?: string[];
}) {
  const links = useMemo(
    () =>
      buildBowelMealLinks(entries, foods, {
        history,
        noBowelMovementDates,
      }),
    [entries, foods, history, noBowelMovementDates],
  );
  // 같은 끼가 여러 배변에 연결될 수 있어, 끼니 수는 중복 없이 센다.
  const linkedMealCount = new Set(
    links.flatMap((link) => link.meals.map((meal) => meal.recordedAt)),
  ).size;

  return (
    <section aria-labelledby="daily-bowel-meal-title">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2
            id="daily-bowel-meal-title"
            className="text-sm font-bold text-amber-800"
          >
            💩 배변과 식단
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
            그날 배변 기록마다 직전 배변 이후 ~ 배변{" "}
            {BOWEL_MEAL_WINDOW.minHours}시간 전까지 먹은 식단을 연결했어요(최대{" "}
            {BOWEL_MEAL_WINDOW.maxHours}시간). 배변 직전 식사와 앞선 배변으로
            이미 빠져나간 식사는 제외하며, 개인 기록의 경향 분석입니다.
          </p>
        </div>
        {links.length > 0 && (
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">
              배변 {links.length}회
            </span>
            <span className="rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-bold text-teal-800">
              식단 {linkedMealCount}끼
            </span>
          </div>
        )}
      </div>

      {links.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="mb-2 text-3xl">📭</p>
          <p className="text-sm font-semibold text-amber-800">
            이 날은 배변 기록이 없어요
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-500">
            {noBowelMovement
              ? "'배변 없음'으로 기록된 날이에요."
              : "배변을 기록하면 그 배변에 관여한 식단을 함께 보여드려요."}
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {links.map((link) => (
            <li
              key={link.bowelId}
              className="card p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-black text-amber-900">
                    {BRISTOL_EMOJIS[link.bristolType] ?? "💩"}{" "}
                    {formatBowelTime(link.recordedAt)}
                    <span className="ml-1.5 text-xs font-semibold text-amber-600">
                      {link.bristolType}형
                    </span>
                  </p>
                  {link.memo && (
                    <p
                      className="mt-1 truncate text-[11px] text-gray-400"
                      title={link.memo}
                    >
                      {link.memo}
                    </p>
                  )}
                </div>
                {link.hasPain && (
                  <span className="shrink-0 rounded-full border border-red-100 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-500">
                    통증 있음
                  </span>
                )}
              </div>

              <div className="mt-3 rounded-2xl bg-amber-50/70 p-3">
                <p className="text-[11px] font-bold text-amber-800">
                  🍽️ 이 배변 활동에 관여한 식단
                </p>

                {link.meals.length === 0 ? (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-gray-500">
                    직전 배변 이후 ~ 배변 {BOWEL_MEAL_WINDOW.minHours}시간
                    전(최대 {BOWEL_MEAL_WINDOW.maxHours}시간)에 기록된 식단이
                    없어요.
                  </p>
                ) : (
                  <>
                    {link.previousPooRecordedAt && (
                      <p className="mt-1 text-[10px] leading-relaxed text-gray-400">
                        직전 배변 {formatMealTime(link.previousPooRecordedAt)}{" "}
                        이후에 먹은 식단만 보여드려요.
                      </p>
                    )}
                    <p className="mt-1 text-[10px] leading-relaxed text-amber-600">
                      {link.tags
                        .slice(0, 4)
                        .map(
                          (tag) =>
                            `${FOOD_TAG_META[tag].emoji} ${FOOD_TAG_META[tag].label}`,
                        )
                        .join(" · ")}
                    </p>
                    <ul className="mt-2 flex flex-col gap-2">
                      {link.meals.map((meal) => (
                        <li
                          key={meal.recordedAt}
                          className="rounded-xl bg-white/90 px-3 py-2 shadow-[0_1px_0_rgba(0,0,0,0.02)]"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="min-w-0 truncate text-xs font-semibold text-teal-950">
                              {meal.menus.join(", ")}
                            </p>
                            <span className="shrink-0 text-[10px] font-bold text-amber-600">
                              {meal.elapsedLabel}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] text-gray-400">
                            {formatMealTime(meal.recordedAt)}
                          </p>
                          {meal.tags.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {meal.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-full border border-teal-100 bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800"
                                >
                                  {FOOD_TAG_META[tag].emoji}{" "}
                                  {FOOD_TAG_META[tag].label}
                                </span>
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
