"use client";

import {useMemo} from "react";
import {
  buildDietReport,
  FOOD_TAG_META,
  type DietBalanceItem,
  type DietMeal,
  type FoodEntry,
  type WorkoutSession,
} from "@poo-diary/shared";

const TONE_STYLES = {
  warn: "bg-orange-50 border-orange-100",
  info: "bg-sky-50 border-sky-100",
  good: "bg-green-50 border-green-100",
} as const;

const percent = (value: number) => `${Math.round(value * 100)}%`;

/** 볼륨은 kg 단위가 커서 1t 이상은 톤으로 줄여 보여준다. */
const volumeText = (kg: number) =>
  kg <= 0
    ? "–"
    : kg >= 1000
      ? `${(kg / 1000).toFixed(1)}t`
      : `${kg.toLocaleString("ko-KR")}kg`;

const timeText = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));

const dateText = (dateKey: string) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "short",
    day: "numeric",
  }).format(new Date(`${dateKey}T00:00:00+09:00`));

const weekText = (weekStart: string) => {
  const [, month, day] = weekStart.split("-");
  return `${Number(month)}/${Number(day)}`;
};

function barColor(item: DietBalanceItem) {
  if (item.positive) return "bg-emerald-400";
  return item.rate >= 0.25 ? "bg-rose-400" : "bg-amber-300";
}

function MealRow({meal}: {meal: DietMeal}) {
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-amber-50/70 px-3 py-2.5">
      <span className="mt-0.5 grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg bg-white text-base shadow-sm">
        🌙
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-teal-950">
          {meal.menus.join(", ")}
        </p>
        <p className="text-[11px] text-gray-400">
          {dateText(meal.dateKey)} {timeText(meal.recordedAt)}
        </p>
      </div>
      {meal.tags.length > 0 && (
        <span
          className="mt-0.5 flex-shrink-0 text-[15px]"
          aria-hidden="true"
        >
          {meal.tags
            .slice(0, 3)
            .map((tag) => FOOD_TAG_META[tag].emoji)
            .join("")}
        </span>
      )}
    </li>
  );
}

function WeeklyVolumeChart({
  weekly,
}: {
  weekly: {weekStart: string; volumeKg: number; workoutDays: number}[];
}) {
  const points = weekly.slice(-8);
  const maxVolume = Math.max(1, ...points.map((point) => point.volumeKg));

  return (
    <div
      className="mt-4 flex h-32 items-end gap-1.5"
      role="img"
      aria-label="주간 근력 볼륨 추이"
    >
      {points.map((point) => (
        <div
          key={point.weekStart}
          className="flex min-w-0 flex-1 flex-col items-center justify-end"
        >
          <span className="mb-1 whitespace-nowrap text-[9px] font-bold text-amber-800">
            {volumeText(point.volumeKg)}
          </span>
          <div
            className="w-full rounded-t-md bg-sky-400"
            style={{
              height: `${Math.max(6, (point.volumeKg / maxVolume) * 72)}px`,
            }}
            title={`${weekText(point.weekStart)} 주 · ${point.workoutDays}일 · ${volumeText(point.volumeKg)}`}
          />
          <span className="mt-1 whitespace-nowrap text-[9px] text-gray-400">
            {weekText(point.weekStart)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function DietReport({
  foods,
  workouts,
  periodLabel,
}: {
  foods: FoodEntry[];
  workouts: WorkoutSession[];
  periodLabel: string;
}) {
  const report = useMemo(
    () => buildDietReport({foods, workouts}),
    [foods, workouts],
  );
  const {lateNight, balance, workout, warnings} = report;
  const vegetable = balance.find((item) => item.key === "vegetable");
  const hasWeeklyVolume = workout.weekly.some((week) => week.volumeKg > 0);

  if (report.totalMeals === 0 && workout.sessions === 0) {
    return (
      <div className="card mt-2 p-8 text-center">
        <p className="mb-3 text-4xl">📋</p>
        <p className="mb-2 font-bold text-amber-900">
          선택한 기간에 기록이 없어요
        </p>
        <p className="text-xs leading-relaxed text-amber-500">
          식단과 운동을 기록하면 야식·식단 밸런스·근력 볼륨을 한 번에 정리해
          드려요.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card p-5">
        <p className="text-xs font-medium uppercase tracking-widest text-amber-500">
          Self report
        </p>
        <h2 className="mt-1 text-xl font-black text-amber-900">
          식단 · 야식 셀프 리포트
        </h2>
        <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
          {periodLabel} · 메뉴가 기록된 {report.totalMeals}끼와 운동{" "}
          {workout.workoutDays}일을 기준으로 계산했어요.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {[
            {
              label: "야식",
              value: `${lateNight.count}`,
              unit: "끼",
              caption:
                lateNight.totalMeals > 0
                  ? `전체의 ${percent(lateNight.rate)}`
                  : "-",
            },
            {
              label: "채소 포함",
              value: vegetable ? percent(vegetable.rate) : "-",
              unit: "",
              caption: vegetable ? `${vegetable.mealCount}끼` : "-",
            },
            {
              label: "운동 일수",
              value: `${workout.workoutDays}`,
              unit: "일",
              caption: `기록 ${workout.sessions}회`,
            },
            {
              label: "근력 볼륨",
              value: workout.volumeKg > 0 ? volumeText(workout.volumeKg) : "-",
              unit: "",
              caption: `세트 ${workout.setCount}개`,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl bg-amber-50 px-3 py-3"
            >
              <p className="text-[11px] text-amber-500">{stat.label}</p>
              <p className="mt-0.5 truncate text-xl font-black text-amber-900">
                {stat.value}
                {stat.unit && (
                  <span className="ml-0.5 text-xs font-normal text-amber-600">
                    {stat.unit}
                  </span>
                )}
              </p>
              <p className="truncate text-[10px] text-gray-400">
                {stat.caption}
              </p>
            </div>
          ))}
        </div>
      </section>

      {warnings.length > 0 && (
        <section className="flex flex-col gap-2">
          {warnings.map((warning) => (
            <div
              key={warning.title}
              className={`rounded-3xl border p-4 ${TONE_STYLES[warning.tone]}`}
            >
              <div className="mb-1 flex items-center gap-2">
                <span className="text-lg">{warning.emoji}</span>
                <p className="text-sm font-bold text-gray-800">
                  {warning.title}
                </p>
              </div>
              <p className="pl-7 text-xs leading-relaxed text-gray-600">
                {warning.message}
              </p>
            </div>
          ))}
        </section>
      )}

      <section
        className="card p-5"
        aria-labelledby="late-night-title"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              id="late-night-title"
              className="text-sm font-black text-amber-900"
            >
              🌙 야식 리포트
            </h2>
            <p className="mt-1 text-[10px] text-gray-400">
              밤 {lateNight.windowStartHour}시 ~ 새벽 {lateNight.windowEndHour}
              시 식사
            </p>
          </div>
          <p className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">
            {lateNight.dayCount}일
          </p>
        </div>

        {lateNight.totalMeals === 0 ? (
          <p className="mt-4 rounded-2xl bg-gray-50 px-3 py-3 text-xs text-gray-500">
            메뉴가 기록된 식사가 없어 야식 비율을 계산하지 못했어요.
          </p>
        ) : (
          <>
            <div className="mt-4 flex items-end justify-between gap-3">
              <p className="text-4xl font-black text-amber-900">
                {lateNight.count}
                <span className="ml-1 text-base font-normal text-amber-600">
                  끼
                </span>
              </p>
              <p className="pb-1 text-xs font-semibold text-gray-500">
                전체 {lateNight.totalMeals}끼 중 {percent(lateNight.rate)}
              </p>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-indigo-400"
                style={{
                  width: `${Math.min(100, Math.round(lateNight.rate * 100))}%`,
                }}
              />
            </div>

            {lateNight.recent.length > 0 ? (
              <ul className="mt-4 flex flex-col gap-2">
                {lateNight.recent.map((meal) => (
                  <MealRow
                    key={meal.recordedAt}
                    meal={meal}
                  />
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-2xl bg-green-50 px-3 py-3 text-xs text-green-700">
                이 기간에는 야식 기록이 없어요. 이대로 유지해 봐요 👍
              </p>
            )}
          </>
        )}
      </section>

      <section
        className="card p-5"
        aria-labelledby="diet-balance-title"
      >
        <h2
          id="diet-balance-title"
          className="text-sm font-black text-amber-900"
        >
          🥗 식단 밸런스
        </h2>
        <p className="mt-1 text-[10px] leading-relaxed text-gray-400">
          끼니에 붙은 식단 분류를 묶어서 비율을 냈어요. 한 끼에 여러 태그가
          있어도 한 번만 세요.
        </p>
        {report.totalMeals === 0 ? (
          <p className="mt-4 rounded-2xl bg-gray-50 px-3 py-3 text-xs text-gray-500">
            이 기간에 식단 기록이 없어요.
          </p>
        ) : (
          <>
            <ul className="mt-4 flex flex-col gap-3">
              {balance.map((item) => (
                <li key={item.key}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-amber-900">
                      {item.emoji} {item.label}
                    </span>
                    <span className="flex-shrink-0 text-gray-500">
                      {item.mealCount}끼 ·{" "}
                      <b className="text-amber-800">{percent(item.rate)}</b>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full ${barColor(item)}`}
                      style={{
                        width: `${Math.min(100, Math.round(item.rate * 100))}%`,
                      }}
                    />
                  </div>
                  {item.tagCounts.length > 0 && (
                    <p className="mt-1 truncate text-[10px] text-gray-400">
                      {item.tagCounts
                        .slice(0, 3)
                        .map(
                          (tag) =>
                            `${FOOD_TAG_META[tag.tag].label} ${tag.count}`,
                        )
                        .join(" · ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {report.taggedMeals < report.totalMeals && (
              <p className="mt-3 rounded-2xl bg-gray-50 px-3 py-2 text-[10px] leading-relaxed text-gray-500">
                태그 없이 메뉴만 남은 끼니{" "}
                {report.totalMeals - report.taggedMeals}끼는 비율에 잡히지
                않았어요. 식단 기록에서 분류를 골라 주면 더 정확해져요.
              </p>
            )}
            {report.tagOnlyRecords > 0 && (
              <p className="mt-2 text-[10px] leading-relaxed text-gray-400">
                배변 기록에서 옮겨온 태그 전용 기록 {report.tagOnlyRecords}건은
                식사 시각이 아니어서 뺐어요.
              </p>
            )}
          </>
        )}
      </section>

      <section
        className="card p-5"
        aria-labelledby="workout-volume-title"
      >
        <h2
          id="workout-volume-title"
          className="text-sm font-black text-amber-900"
        >
          💪 운동 & 볼륨
        </h2>
        <p className="mt-1 text-[10px] text-gray-400">
          근력 볼륨은 세트마다 무게 × 횟수를 더한 값이에요. 맨몸 세트는 볼륨에서
          빠져요.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            {label: "운동 일수", value: `${workout.workoutDays}`, unit: "일"},
            {label: "총 세트", value: `${workout.setCount}`, unit: "개"},
            {label: "볼륨", value: volumeText(workout.volumeKg), unit: ""},
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl bg-sky-50 px-2 py-3 text-center"
            >
              <p className="text-[10px] text-sky-700">{stat.label}</p>
              <p className="mt-0.5 truncate text-base font-black text-sky-900">
                {stat.value}
                {stat.unit && (
                  <span className="ml-0.5 text-[10px] font-normal">
                    {stat.unit}
                  </span>
                )}
              </p>
            </div>
          ))}
        </div>

        {workout.sessions === 0 ? (
          <p className="mt-4 rounded-2xl bg-gray-50 px-3 py-3 text-xs text-gray-500">
            이 기간에 운동 기록이 없어요.
          </p>
        ) : (
          <>
            {hasWeeklyVolume ? (
              <WeeklyVolumeChart weekly={workout.weekly} />
            ) : (
              <p className="mt-4 rounded-2xl bg-gray-50 px-3 py-3 text-[11px] text-gray-500">
                무게를 남긴 근력 세트가 없어 볼륨 추이는 그리지 않았어요.
              </p>
            )}
            {workout.topExercises.length > 0 && (
              <div className="mt-4">
                <h3 className="text-[11px] font-bold text-gray-500">
                  볼륨이 큰 운동
                </h3>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {workout.topExercises.map((exercise) => (
                    <li
                      key={exercise.exercise}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate font-semibold text-amber-900">
                        {exercise.exercise}
                      </span>
                      <span className="flex-shrink-0 text-gray-500">
                        {exercise.setCount}세트 ·{" "}
                        {exercise.volumeKg > 0
                          ? volumeText(exercise.volumeKg)
                          : "맨몸"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
