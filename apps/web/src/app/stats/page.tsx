"use client";

import {useDailyBowelStatuses, useDiaryList} from "@/hooks/useDiary";
import {useWorkouts} from "@/hooks/useWorkout";
import {useFoodEntries} from "@/hooks/useFood";
import {DailyBowelMealLink} from "@/components/analysis/DailyBowelMealLink";
import {AnalyticsHeader} from "@/components/analysis/AnalyticsHeader";
import {DietBalance} from "@/components/analysis/DietBalance";
import {FoodGoalSummary} from "@/components/analysis/FoodGoalSummary";
import {useProfile} from "@/hooks/useProfile";
import {calcFoodCorrelations, FOOD_EFFECT_WINDOW} from "@/lib/foodCorrelation";
import {
  buildDietReport,
  DEFAULT_GOAL_MODE,
  FOOD_TAG_META,
  cardioSeconds,
  formatCardioDuration,
} from "@poo-diary/shared";
import type {DiaryEntry, FoodEntry, FoodTag} from "@poo-diary/shared";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect, useMemo, useState} from "react";

type PeriodType = "day" | "week" | "month" | "all";
type StatsCategory = "bowel" | "workout" | "food";

const STAT_CATEGORIES = [
  ["bowel", "💩 배변"],
  ["workout", "💪 운동"],
  ["food", "🍽️ 식단"],
] as const satisfies readonly (readonly [StatsCategory, string])[];

const PERIOD_LABELS: Record<PeriodType, string> = {
  day: "일간",
  week: "주간",
  month: "월간",
  all: "전체",
};

const FEATURED_STRENGTH_EXERCISES = [
  "스쿼트",
  "컨벤셔널 데드리프트",
  "벤치 프레스",
  "오버헤드 숄더 프레스",
] as const;

const compactExerciseName = (name: string) => name.replaceAll(" ", "");

function StrengthTrendChart({
  label,
  points,
}: {
  label: string;
  points: Array<{date: string; weight: number}>;
}) {
  const maxWeight = Math.max(1, ...points.map((point) => point.weight));
  return (
    <section className="card p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-black text-amber-900">🏋️ {label}</h3>
        <span className="text-[11px] font-semibold text-sky-600">
          최근 {points.length}회
        </span>
      </div>
      <div className="mt-4 flex h-28 items-end gap-1.5">
        {points.map((point) => (
          <div
            key={point.date}
            className="flex min-w-0 flex-1 flex-col items-center justify-end"
          >
            <span className="mb-1 text-[10px] font-bold text-amber-800">
              {point.weight}kg
            </span>
            <div
              className="w-full min-h-1 rounded-t-md bg-sky-400"
              style={{
                height: `${Math.max(6, (point.weight / maxWeight) * 76)}px`,
              }}
            />
            <span className="mt-1 whitespace-nowrap text-[9px] text-gray-400">
              {point.date.slice(5).replace("-", "/")}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function CategoryTabs({
  category,
  onChange,
}: {
  category: StatsCategory;
  onChange: (category: StatsCategory) => void;
}) {
  return (
    <div className="mb-4 flex gap-1 rounded-2xl bg-amber-100/60 p-1">
      {STAT_CATEGORIES.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={category === key}
          onClick={() => onChange(key)}
          className={`flex-1 rounded-xl py-2 text-xs font-semibold ${category === key ? "bg-white text-amber-900 shadow-sm" : "text-amber-600"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** 기간 탭과 이전/다음 탐색. 식단과 배변 화면이 같은 기간 상태를 쓴다. */
function PeriodFilter({
  periodType,
  title,
  isCurrentPeriod,
  onChangeType,
  onChangeCursor,
}: {
  periodType: PeriodType;
  title: string;
  isCurrentPeriod: boolean;
  onChangeType: (type: PeriodType) => void;
  onChangeCursor: (updater: (date: Date) => Date) => void;
}) {
  return (
    <>
      <div className="mb-4 flex gap-1 rounded-2xl bg-amber-100/60 p-1">
        {(["day", "week", "month", "all"] as PeriodType[]).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => {
              onChangeType(type);
              if (type !== "all") onChangeCursor(() => new Date());
            }}
            className={`flex-1 rounded-xl py-2 text-xs font-semibold transition-all duration-150 ${periodType === type ? "bg-white text-amber-900 shadow-sm" : "text-amber-600"}`}
          >
            {PERIOD_LABELS[type]}
          </button>
        ))}
      </div>
      {periodType !== "all" ? (
        <div className="card mb-5 flex items-center justify-between px-3 py-2">
          <button
            type="button"
            aria-label="이전 기간"
            onClick={() =>
              onChangeCursor((date) => movePeriod(periodType, date, -1))
            }
            className="h-10 w-10 rounded-xl text-xl text-amber-700 active:bg-amber-50"
          >
            ‹
          </button>
          <div className="text-center">
            <p className="text-sm font-bold text-amber-900">{title}</p>
            {!isCurrentPeriod && (
              <button
                type="button"
                onClick={() => onChangeCursor(() => new Date())}
                className="mt-0.5 text-[10px] font-semibold text-amber-500"
              >
                현재 기간으로 돌아가기
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label="다음 기간"
            disabled={isCurrentPeriod}
            onClick={() =>
              onChangeCursor((date) => movePeriod(periodType, date, 1))
            }
            className="h-10 w-10 rounded-xl text-xl text-amber-700 active:bg-amber-50 disabled:opacity-20"
          >
            ›
          </button>
        </div>
      ) : (
        <p className="mb-5 text-center text-xs font-semibold text-amber-600">
          지금까지 작성한 모든 기록을 분석해요
        </p>
      )}
    </>
  );
}

function StatsTitle({
  category,
  onCategoryChange,
}: {
  category: StatsCategory;
  onCategoryChange: (category: StatsCategory) => void;
}) {
  return (
    <>
      <AnalyticsHeader title="통계" />
      <CategoryTabs
        category={category}
        onChange={onCategoryChange}
      />
    </>
  );
}

function startOfPeriod(type: Exclude<PeriodType, "all">, date: Date): Date {
  if (type === "day") {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }
  if (type === "week") {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start;
  }
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function getPeriodRange(
  type: Exclude<PeriodType, "all">,
  date: Date,
): {start: Date; end: Date} {
  const start = startOfPeriod(type, date);
  const end = new Date(start);
  if (type === "day") end.setDate(end.getDate() + 1);
  if (type === "week") end.setDate(end.getDate() + 7);
  if (type === "month") end.setMonth(end.getMonth() + 1);
  return {start, end};
}

function movePeriod(
  type: Exclude<PeriodType, "all">,
  date: Date,
  amount: number,
): Date {
  const next = new Date(date);
  if (type === "day") next.setDate(next.getDate() + amount);
  if (type === "week") next.setDate(next.getDate() + amount * 7);
  if (type === "month") next.setMonth(next.getMonth() + amount, 1);
  return next;
}

function formatPeriod(type: PeriodType, date: Date): string {
  if (type === "all") return "전체";
  const formatter = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "short",
    day: type === "month" ? undefined : "numeric",
  });
  if (type !== "week") return formatter.format(date);
  const {start, end} = getPeriodRange("week", date);
  const lastDay = new Date(end.getTime() - 1);
  return `${formatter.format(start)} – ${new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
  }).format(lastDay)}`;
}

function calcTopMenus(entries: DiaryEntry[]): {name: string; count: number}[] {
  const map = new Map<string, number>();
  for (const entry of entries) {
    if (!entry.mealNote) continue;
    for (const raw of entry.mealNote.split(",")) {
      const name = raw.trim();
      if (name) map.set(name, (map.get(name) ?? 0) + 1);
    }
  }
  return Array.from(map.entries())
    .map(([name, count]) => ({name, count}))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

function calcStats(entries: DiaryEntry[]) {
  if (entries.length === 0) return {count: 0, avgBristol: 0, painCount: 0};
  const avgBristol =
    Math.round(
      (entries.reduce((s, e) => s + e.bristolType, 0) / entries.length) * 10,
    ) / 10;
  const painCount = entries.filter((e) => e.hasPain).length;
  return {count: entries.length, avgBristol, painCount};
}

const WEEKDAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function calcWeeklyCounts(entries: DiaryEntry[], cursor: Date) {
  const weekStart = startOfPeriod("week", cursor);
  const counts = new Map<string, number>();

  for (const entry of entries) {
    const key = dateKey(new Date(entry.recordedAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return WEEKDAY_LABELS.map((label, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    return {label, date, count: counts.get(dateKey(date)) ?? 0};
  });
}

function WeeklyCountChart({
  entries,
  cursor,
}: {
  entries: DiaryEntry[];
  cursor: Date;
}) {
  const days = calcWeeklyCounts(entries, cursor);
  const actualMax = Math.max(...days.map((day) => day.count));
  const scaleMax = Math.max(actualMax, 1);
  const yTicks = Array.from(new Set([0, Math.ceil(scaleMax / 2), scaleMax]));
  const left = 30;
  const right = 306;
  const top = 24;
  const bottom = 132;
  const xStep = (right - left) / (days.length - 1);
  const y = (count: number) => bottom - (count / scaleMax) * (bottom - top);
  const points = days
    .map((day, index) => `${left + index * xStep},${y(day.count)}`)
    .join(" ");

  return (
    <section
      className="mb-6"
      aria-labelledby="weekly-count-title"
    >
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2
            id="weekly-count-title"
            className="text-sm font-bold text-amber-800"
          >
            📈 일주일간 배변 횟수
          </h2>
          <p className="mt-1 text-[10px] text-amber-500">
            요일별 기록 횟수를 비교해요
          </p>
        </div>
        <p className="text-xs font-bold text-amber-900">최대 {actualMax}회</p>
      </div>

      <div className="card overflow-hidden p-3">
        <svg
          viewBox="0 0 336 172"
          role="img"
          aria-label={`월요일부터 일요일까지 배변 횟수: ${days
            .map((day) => `${day.label}요일 ${day.count}회`)
            .join(", ")}`}
          className="h-auto w-full"
        >
          <defs>
            <linearGradient
              id="weekly-count-area"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop
                offset="0%"
                stopColor="#f59e0b"
                stopOpacity="0.22"
              />
              <stop
                offset="100%"
                stopColor="#f59e0b"
                stopOpacity="0"
              />
            </linearGradient>
          </defs>

          {yTicks.map((value) => {
            const gridY = y(value);
            return (
              <g key={value}>
                <line
                  x1={left}
                  x2={right}
                  y1={gridY}
                  y2={gridY}
                  stroke="#fde7c3"
                  strokeDasharray={value === 0 ? undefined : "3 4"}
                />
                <text
                  x={left - 7}
                  y={gridY + 3}
                  textAnchor="end"
                  className="fill-amber-500 text-[8px]"
                >
                  {value}
                </text>
              </g>
            );
          })}

          <polygon
            points={`${left},${bottom} ${points} ${right},${bottom}`}
            fill="url(#weekly-count-area)"
          />
          <polyline
            points={points}
            fill="none"
            stroke="#d97706"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {days.map((day, index) => {
            const pointX = left + index * xStep;
            const pointY = y(day.count);
            return (
              <g key={day.label}>
                <circle
                  cx={pointX}
                  cy={pointY}
                  r="5"
                  fill="white"
                  stroke="#d97706"
                  strokeWidth="3"
                />
                <text
                  x={pointX}
                  y={Math.max(pointY - 10, 11)}
                  textAnchor="middle"
                  className="fill-amber-900 text-[9px] font-bold"
                >
                  {day.count}회
                </text>
                <text
                  x={pointX}
                  y="156"
                  textAnchor="middle"
                  className="fill-amber-700 text-[10px] font-semibold"
                >
                  {day.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}

/** 기록 시각 기준 평균 배변 간격(일). 하루 여러 기록도 각각 반영한다. */
function calcAvgInterval(entries: DiaryEntry[]): number | null {
  if (entries.length < 2) return null;

  const timestamps = entries
    .map((entry) => new Date(entry.recordedAt).getTime())
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (timestamps.length < 2) return null;

  let totalMs = 0;
  for (let i = 1; i < timestamps.length; i++) {
    totalMs += timestamps[i] - timestamps[i - 1];
  }

  const avgDays = totalMs / (timestamps.length - 1) / 86_400_000;
  return Math.round(avgDays * 10) / 10;
}

function calcStreak(entries: DiaryEntry[]): number {
  const dates = new Set(
    entries.map((e) => new Date(e.recordedAt).toLocaleDateString("ko-KR")),
  );
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  while (dates.has(cursor.toLocaleDateString("ko-KR"))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function bristolColor(avg: number) {
  if (avg <= 2) return "#3B82F6";
  if (avg <= 4.5) return "#22C55E";
  return "#EF4444";
}

function bristolLabel(avg: number) {
  if (avg <= 2) return "변비 경향";
  if (avg <= 4.5) return "정상 범위";
  return "설사 경향";
}

const MIN_CONDITION_SAMPLE = 3;

function conditionStats(entries: DiaryEntry[]) {
  const {count, avgBristol, painCount} = calcStats(entries);
  return {
    count,
    avgBristol,
    painRate: count === 0 ? 0 : Math.round((painCount / count) * 100),
  };
}

interface ComparisonGroup {
  label: string;
  entries: DiaryEntry[];
}

function ConditionComparison({
  emoji,
  title,
  left,
  right,
}: {
  emoji: string;
  title: string;
  left: ComparisonGroup;
  right: ComparisonGroup;
}) {
  const leftStats = conditionStats(left.entries);
  const rightStats = conditionStats(right.entries);
  const ready =
    leftStats.count >= MIN_CONDITION_SAMPLE &&
    rightStats.count >= MIN_CONDITION_SAMPLE;

  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-lg">{emoji}</span>
        <h4 className="font-bold text-sm text-amber-900">{title}</h4>
      </div>
      {ready ? (
        <div className="grid grid-cols-2 gap-2">
          {[
            {group: left, stats: leftStats},
            {group: right, stats: rightStats},
          ].map(({group, stats}) => (
            <div
              key={group.label}
              className="rounded-2xl bg-amber-50 p-3"
            >
              <p className="text-xs font-bold text-amber-800 mb-2">
                {group.label}
              </p>
              <p className="text-xs text-gray-600">
                평균{" "}
                <strong className="text-amber-900">{stats.avgBristol}형</strong>
              </p>
              <p className="text-xs text-gray-600">
                통증 <strong className="text-red-500">{stats.painRate}%</strong>
              </p>
              <p className="mt-1 text-[10px] text-gray-400">
                {stats.count}건 기준
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-gray-50 px-3 py-3">
          <p className="text-xs text-gray-600 mb-1">
            양쪽 조건이 각각 {MIN_CONDITION_SAMPLE}건 이상이면 비교해드려요.
          </p>
          <p className="text-[10px] text-gray-400">
            {left.label} {Math.min(leftStats.count, MIN_CONDITION_SAMPLE)}/
            {MIN_CONDITION_SAMPLE} · {right.label}{" "}
            {Math.min(rightStats.count, MIN_CONDITION_SAMPLE)}/
            {MIN_CONDITION_SAMPLE}
          </p>
        </div>
      )}
    </div>
  );
}

function ConditionAnalysis({
  entries,
  cycleEnabled,
}: {
  entries: DiaryEntry[];
  cycleEnabled: boolean;
}) {
  const menstrualGroups = Array.from({length: 7}, (_, index) => {
    const day = index + 1;
    return {
      day,
      entries: entries.filter((entry) => entry.menstrualDay === day),
    };
  });
  const qualifiedMenstrualGroups = menstrualGroups.filter(
    (group) => group.entries.length >= MIN_CONDITION_SAMPLE,
  );

  return (
    <section className="mt-4 flex flex-col gap-3">
      <div>
        <p className="text-xs font-medium text-amber-500 tracking-widest uppercase mb-1">
          Condition
        </p>
        <h3 className="text-lg font-black text-amber-900">컨디션별 비교</h3>
        <p className="mt-1 text-[10px] leading-relaxed text-gray-400">
          각 조건과 배변 기록의 관계를 비교한 참고 지표이며, 원인을 의미하지는
          않아요.
        </p>
      </div>

      {cycleEnabled && (
        <>
          <ConditionComparison
            emoji="🩸"
            title="월경 중과 비월경 중"
            left={{
              label: "월경 중",
              entries: entries.filter((entry) => entry.menstrualDay != null),
            }}
            right={{
              label: "비월경 중",
              entries: entries.filter((entry) => entry.menstrualDay == null),
            }}
          />

          <div className="card p-4">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-lg">📅</span>
              <h4 className="font-bold text-sm text-amber-900">
                월경 일차별 배변 상태
              </h4>
            </div>
            {qualifiedMenstrualGroups.length > 0 ? (
              <div className="flex flex-col gap-2">
                {qualifiedMenstrualGroups.map((group) => {
                  const stats = conditionStats(group.entries);
                  return (
                    <div
                      key={group.day}
                      className="grid grid-cols-[1fr_auto_auto] items-center gap-3 rounded-2xl bg-rose-50 px-3 py-2.5"
                    >
                      <div>
                        <p className="text-xs font-bold text-rose-800">
                          {group.day === 7 ? "7일 이상" : `${group.day}일차`}
                        </p>
                        <p className="text-[10px] text-gray-400">
                          {stats.count}건 기준
                        </p>
                      </div>
                      <p className="text-xs text-gray-600">
                        평균{" "}
                        <strong className="text-amber-900">
                          {stats.avgBristol}형
                        </strong>
                      </p>
                      <p className="text-xs text-gray-600">
                        통증{" "}
                        <strong className="text-red-500">
                          {stats.painRate}%
                        </strong>
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-gray-50 px-3 py-3">
                <p className="text-xs text-gray-600">
                  같은 월경 일차의 기록이 {MIN_CONDITION_SAMPLE}건 이상이면
                  분석해드려요.
                </p>
                {menstrualGroups.some((group) => group.entries.length > 0) && (
                  <p className="mt-1 text-[10px] text-gray-400">
                    {menstrualGroups
                      .filter((group) => group.entries.length > 0)
                      .map(
                        (group) =>
                          `${group.day === 7 ? "7일 이상" : `${group.day}일차`} ${group.entries.length}/${MIN_CONDITION_SAMPLE}`,
                      )
                      .join(" · ")}
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}

      <ConditionComparison
        emoji="😴"
        title="수면 충분 여부"
        left={{
          label: "충분히 잔 날",
          entries: entries.filter((entry) => entry.hadEnoughSleep),
        }}
        right={{
          label: "부족하게 잔 날",
          entries: entries.filter((entry) => !entry.hadEnoughSleep),
        }}
      />

      <ConditionComparison
        emoji="🍽️"
        title="과식 여부"
        left={{
          label: "과식한 날",
          entries: entries.filter((entry) => entry.overate),
        }}
        right={{
          label: "과식하지 않은 날",
          entries: entries.filter((entry) => !entry.overate),
        }}
      />
    </section>
  );
}

interface Advice {
  emoji: string;
  title: string;
  message: string;
  color: string;
}

function buildAdvices(entries: DiaryEntry[], foods: FoodEntry[]): Advice[] {
  if (entries.length === 0) return [];
  const advices: Advice[] = [];

  const {avgBristol, painCount} = calcStats(entries);
  const painRate = painCount / entries.length;
  const streak = calcStreak(entries);
  const foodCorr = calcFoodCorrelations(entries, foods);

  if (avgBristol <= 2) {
    advices.push({
      emoji: "🪨",
      title: "변비 경향이에요",
      message:
        "식이섬유(채소·과일·통곡물)와 하루 2L 이상 수분 섭취를 늘려보세요. 규칙적인 운동도 도움이 돼요!",
      color: "bg-blue-50 border-blue-100",
    });
  } else if (avgBristol <= 4.5) {
    advices.push({
      emoji: "✨",
      title: "잘 배출하고 있어요!",
      message:
        "현재 배변 상태가 이상적인 범위예요. 지금의 식습관과 생활 패턴을 유지해보세요 👏",
      color: "bg-green-50 border-green-100",
    });
  } else if (avgBristol <= 6) {
    advices.push({
      emoji: "🌊",
      title: "설사 경향이 있어요",
      message:
        "자극적이거나 기름진 음식, 카페인·알코올을 줄여보세요. 충분한 휴식도 중요해요.",
      color: "bg-orange-50 border-orange-100",
    });
  } else {
    advices.push({
      emoji: "🚿",
      title: "심한 설사 경향이에요",
      message:
        "수분과 전해질 보충이 필요해요. 증상이 이틀 이상 지속되면 병원 방문을 권장해요.",
      color: "bg-red-50 border-red-100",
    });
  }

  if (painRate > 0.3) {
    advices.push({
      emoji: "😣",
      title: "통증이 잦아요",
      message: `전체 기록의 ${Math.round(painRate * 100)}%에서 통증이 있었어요. 식습관 점검이나 전문의 상담을 고려해보세요.`,
      color: "bg-red-50 border-red-100",
    });
  } else if (painRate === 0 && entries.length >= 3) {
    advices.push({
      emoji: "😊",
      title: "통증 없이 건강해요!",
      message: "지금까지 기록된 통증이 없어요. 훌륭한 장 건강이에요!",
      color: "bg-green-50 border-green-100",
    });
  }

  const worstFood = foodCorr.filter(
    (f) => f.count >= 2 && f.avgBristolType >= 5.5,
  )[0];
  if (worstFood) {
    const meta = FOOD_TAG_META[worstFood.food];
    advices.push({
      emoji: meta.emoji,
      title: `${meta.label}이(가) 소화에 영향을 줘요`,
      message: `${meta.label}을(를) 먹은 날의 평균 브리스톨 유형이 ${worstFood.avgBristolType}형이에요. 섭취량을 조절해보세요.`,
      color: "bg-orange-50 border-orange-100",
    });
  }

  const constipationFood = foodCorr.filter(
    (f) => f.count >= 2 && f.avgBristolType <= 2.5,
  )[0];
  if (constipationFood) {
    const meta = FOOD_TAG_META[constipationFood.food];
    advices.push({
      emoji: meta.emoji,
      title: `${meta.label} 후 변비 경향이 있어요`,
      message: `${meta.label}을(를) 먹은 날의 평균 브리스톨 유형이 ${constipationFood.avgBristolType}형이에요. 식이섬유와 함께 섭취해보세요.`,
      color: "bg-blue-50 border-blue-100",
    });
  }

  const waterCorr = foodCorr.find((f) => f.food === "water");
  if (
    waterCorr &&
    waterCorr.avgBristolType >= 3 &&
    waterCorr.avgBristolType <= 4.5
  ) {
    advices.push({
      emoji: "💧",
      title: "수분 섭취가 도움이 되고 있어요!",
      message:
        "충분한 수분을 마신 날의 배변 상태가 이상적이에요. 매일 충분히 드세요.",
      color: "bg-cyan-50 border-cyan-100",
    });
  }

  if (streak >= 7) {
    advices.push({
      emoji: "🏆",
      title: `${streak}일 연속 기록 중!`,
      message: "꾸준한 기록이 건강 패턴 파악의 핵심이에요. 대단해요!",
      color: "bg-amber-50 border-amber-100",
    });
  } else if (streak === 0) {
    advices.push({
      emoji: "📝",
      title: "오늘부터 다시 시작해요",
      message:
        "매일 기록하면 식단과 배변의 상관관계를 더 정확하게 파악할 수 있어요.",
      color: "bg-gray-50 border-gray-100",
    });
  }

  return advices;
}

function AnalysisView({
  entries,
  foods,
  cycleEnabled,
}: {
  entries: DiaryEntry[];
  foods: FoodEntry[];
  cycleEnabled: boolean;
}) {
  const {avgBristol} = calcStats(entries);
  const advices = buildAdvices(entries, foods);
  const scoreColor = bristolColor(avgBristol);
  const avgInterval = calcAvgInterval(entries);

  if (entries.length < 3) {
    return (
      <div className="card p-8 text-center mt-4">
        <p className="text-4xl mb-3">🔍</p>
        <p className="font-bold text-amber-900 mb-2">
          분석하려면 기록이 더 필요해요
        </p>
        <p className="text-xs text-amber-500">
          3개 이상의 기록이 쌓이면 맞춤 분석을 제공해드려요.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5 flex items-center gap-5">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center text-white font-black text-xl flex-shrink-0"
          style={{backgroundColor: scoreColor}}
        >
          {avgBristol}
        </div>
        <div>
          <p className="text-xs text-amber-500 mb-0.5">
            전체 평균 브리스톨 유형
          </p>
          <p
            className="font-black text-lg"
            style={{color: scoreColor}}
          >
            {bristolLabel(avgBristol)}
          </p>
          <p className="text-xs text-gray-400">
            총 {entries.length}개의 기록 기반
          </p>
        </div>
      </div>

      {avgInterval !== null && (
        <div className="card p-5 flex items-center gap-5">
          <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
            <span className="text-2xl">🗓️</span>
          </div>
          <div>
            <p className="text-xs text-amber-500 mb-0.5">평균 배변 간격</p>
            <p className="font-black text-lg text-amber-900">
              {avgInterval}
              <span className="text-base font-normal text-amber-600 ml-1">
                일
              </span>
            </p>
            <p className="text-xs text-gray-400">
              {avgInterval < 0.5
                ? "하루에 여러 번 배변하는 패턴이에요"
                : avgInterval < 1
                  ? "하루 안팎의 간격으로 배변하고 있어요"
                  : avgInterval === 1
                    ? "평균 하루 간격으로 규칙적으로 배변하고 있어요 👍"
                    : avgInterval <= 2
                      ? "1~2일 주기로 배변하고 있어요"
                      : avgInterval <= 3
                        ? "2~3일 주기예요. 식이섬유 섭취를 늘려보세요"
                        : "주기가 긴 편이에요. 변비를 주의하세요"}
            </p>
          </div>
        </div>
      )}

      {advices.map((advice, i) => (
        <div
          key={i}
          className={`rounded-3xl border p-4 ${advice.color}`}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xl">{advice.emoji}</span>
            <p className="font-bold text-sm text-gray-800">{advice.title}</p>
          </div>
          <p className="text-xs text-gray-600 leading-relaxed pl-8">
            {advice.message}
          </p>
        </div>
      ))}

      <ConditionAnalysis
        entries={entries}
        cycleEnabled={cycleEnabled}
      />
    </div>
  );
}

function FoodImpactSection({
  entries,
  foods,
  periodTitle,
}: {
  entries: DiaryEntry[];
  foods: FoodEntry[];
  periodTitle: string;
}) {
  const foodCorrelations = calcFoodCorrelations(entries, foods);
  return (
    <section>
      <h2 className="text-sm font-bold text-amber-800 mb-3">
        🍽️ {periodTitle} 식단 영향 분석
      </h2>
      <p className="-mt-1 mb-3 px-1 text-[11px] leading-relaxed text-gray-400">
        배변 {FOOD_EFFECT_WINDOW.minHours}시간 전부터{" "}
        {FOOD_EFFECT_WINDOW.maxHours}시간 전까지 기록한 식단을 연결해요. 배변
        직전 식사는 제외하고, 통증이나 묽은 변·단단한 변이 있었던 배변 비율과 같은
        기간 태그를 먹은 횟수 대비 배변과 연결된 비율로 위험도를 계산해 2회 이상
        기록된 태그부터 보여 줘요. 이는 개인 기록의 경향 분석입니다.
      </p>
      {entries.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="text-3xl mb-2">📭</p>
          <p className="text-sm font-semibold text-amber-800">
            선택한 기간에 기록이 없어요
          </p>
        </div>
      ) : foodCorrelations.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="text-3xl mb-2">🥗</p>
          <p className="text-xs text-amber-500">
            배변 전 식단 기록이 쌓이면 분석해드려요
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {foodCorrelations.map((item) => {
            const meta = FOOD_TAG_META[item.food];
            const color = bristolColor(item.avgBristolType);
            return (
              <li
                key={item.food}
                className="card p-4"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{meta.emoji}</span>
                    <span className="font-semibold text-amber-900 text-sm">
                      {meta.label}
                    </span>
                  </div>
                  <div className="text-right">
                    <span
                      className="text-xs font-bold"
                      style={{color}}
                    >
                      {bristolLabel(item.avgBristolType)}
                    </span>
                    <span className="text-[10px] text-gray-400 ml-1">
                      ({item.count}회)
                    </span>
                  </div>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden mb-1">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min((item.avgBristolType / 7) * 100, 100)}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-gray-400">
                    평균 {item.avgBristolType}형
                  </span>
                  {item.painRate > 0 && (
                    <span className="text-[10px] text-red-400">
                      통증 {Math.round(item.painRate * 100)}%
                    </span>
                  )}
                </div>
                {item.adverseCount !== undefined && (
                  <div className="mt-1 flex flex-wrap justify-between gap-x-2 text-[10px] text-gray-400">
                    <span
                      className={
                        item.adverseCount > 0 ? "text-amber-600" : undefined
                      }
                    >
                      이상 반응 {Math.round((item.adverseRate ?? 0) * 100)}% (
                      {item.adverseCount}/{item.count})
                    </span>
                    {item.exposureCount !== undefined &&
                      item.exposureCount > 0 && (
                        <span>
                          식단 {item.exposureCount}회 중 배변 연결 {item.count}회
                        </span>
                      )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function StatsPage() {
  const router = useRouter();
  const {data: allEntries = []} = useDiaryList();
  const {data: dailyStatuses = []} = useDailyBowelStatuses();
  const {data: allWorkouts = []} = useWorkouts();
  const {data: allFoods = []} = useFoodEntries();
  const [category, setCategory] = useState<StatsCategory>("bowel");
  const showFoodGoal = category === "food";
  const {data: profile} = useProfile();
  const goalMode = profile?.goalMode ?? DEFAULT_GOAL_MODE;
  const [periodType, setPeriodType] = useState<PeriodType>("week");
  const [cursor, setCursor] = useState(() => new Date());

  useEffect(() => {
    if (
      new URLSearchParams(window.location.search).get("category") === "inbody"
    ) {
      router.replace("/stats/inbody");
    }
  }, [router]);

  const filtered = useMemo(() => {
    if (periodType === "all") return allEntries;
    const {start, end} = getPeriodRange(periodType, cursor);
    return allEntries.filter((entry) => {
      const recordedAt = new Date(entry.recordedAt);
      return recordedAt >= start && recordedAt < end;
    });
  }, [allEntries, cursor, periodType]);

  const isCurrentPeriod =
    periodType === "all" ||
    startOfPeriod(periodType, cursor).getTime() ===
      startOfPeriod(periodType, new Date()).getTime();
  const periodTitle = formatPeriod(periodType, cursor);

  const {count, avgBristol, painCount} = calcStats(filtered);
  const noBowelMovementDays = useMemo(() => {
    const noBowelStatuses = dailyStatuses.filter(
      (status) => status.noBowelMovement,
    );
    if (periodType === "all") return noBowelStatuses.length;
    const {start, end} = getPeriodRange(periodType, cursor);
    return noBowelStatuses.filter((status) => {
      const date = new Date(`${status.date}T00:00:00`);
      return date >= start && date < end;
    }).length;
  }, [cursor, dailyStatuses, periodType]);
  const streak = calcStreak(allEntries);
  const dayNoBowelMovement =
    periodType === "day" &&
    dailyStatuses.some(
      (status) => status.noBowelMovement && status.date === dateKey(cursor),
    );
  // '배변 없음'으로 기록된 날은 일간 배변-식단 연결에서 직전 배변으로 치지 않는다.
  const noBowelMovementDates = useMemo(
    () =>
      dailyStatuses
        .filter((status) => status.noBowelMovement)
        .map((status) => status.date),
    [dailyStatuses],
  );
  const filteredWorkouts = useMemo(() => {
    if (periodType === "all") return allWorkouts;
    const {start, end} = getPeriodRange(periodType, cursor);
    const startKey = dateKey(start);
    const endKey = dateKey(new Date(end.getTime() - 1));
    return allWorkouts.filter(
      (workout) =>
        workout.workoutDate >= startKey && workout.workoutDate <= endKey,
    );
  }, [allWorkouts, cursor, periodType]);
  const filteredFoods = useMemo(() => {
    if (periodType === "all") return allFoods;
    const {start, end} = getPeriodRange(periodType, cursor);
    return allFoods.filter((food) => {
      const time = new Date(food.recordedAt);
      return time >= start && time < end;
    });
  }, [allFoods, cursor, periodType]);
  const previousFoods = useMemo(() => {
    if (!showFoodGoal || periodType === "all") return [];
    const end = startOfPeriod(periodType, cursor);
    const start = movePeriod(periodType, end, -1);
    return allFoods.filter((food) => {
      const time = new Date(food.recordedAt);
      return time >= start && time < end;
    });
  }, [allFoods, cursor, periodType, showFoodGoal]);
  const featuredStrengthTrends = useMemo(
    () =>
      FEATURED_STRENGTH_EXERCISES.map((label) => {
        const highestByDate = new Map<string, number>();
        allWorkouts.forEach((workout) => {
          workout.strengthSets.forEach((set) => {
            if (
              compactExerciseName(set.exercise) !==
                compactExerciseName(label) ||
              typeof set.weightKg !== "number" ||
              set.weightKg <= 0
            ) {
              return;
            }
            highestByDate.set(
              workout.workoutDate,
              Math.max(
                highestByDate.get(workout.workoutDate) ?? 0,
                set.weightKg,
              ),
            );
          });
        });
        return {
          label,
          points: [...highestByDate.entries()]
            .sort(([left], [right]) => left.localeCompare(right))
            .slice(-7)
            .map(([date, weight]) => ({date, weight})),
        };
      }).filter((trend) => trend.points.length > 0),
    [allWorkouts],
  );

  if (category === "workout") {
    const runningDistance = filteredWorkouts
      .filter((workout) => workout.kind === "running")
      .reduce((sum, workout) => sum + (workout.running?.distanceKm ?? 0), 0);
    const cardioRecords = filteredWorkouts.flatMap((workout) =>
      workout.kind === "cardio" ? (workout.cardioRecords ?? []) : [],
    );
    const cardioTotalSeconds = cardioRecords.reduce(
      (sum, record) =>
        sum + cardioSeconds(record.durationMinutes, record.durationSeconds),
      0,
    );
    const workoutCounts = (
      [
        ["strength", "🏋️ 웨이트"],
        ["climbing", "🧗 클라이밍"],
        ["running", "🏃 러닝"],
        ["cardio", "🔥 유산소"],
        ["walking", "🚶 걷기"],
        ["cycling", "🚴 자전거"],
        ["swimming", "🏊 수영"],
        ["yoga", "🧘 요가"],
        ["pilates", "🤸 필라테스"],
        ["ball-sports", "🏸 구기 운동"],
        ["volleyball", "🏐 배구"],
        ["other", "📝 기타"],
      ] as const
    )
      .map(([kind, label]) => ({
        kind,
        label,
        count: filteredWorkouts.filter((workout) => workout.kind === kind)
          .length,
      }))
      .filter((item) => item.count > 0);
    const gymCounts = Object.entries(
      filteredWorkouts
        .filter(
          (workout) => workout.kind === "climbing" && workout.gymName?.trim(),
        )
        .reduce<Record<string, number>>((acc, workout) => {
          const gym = workout.gymName!.trim();
          return {...acc, [gym]: (acc[gym] ?? 0) + 1};
        }, {}),
    ).sort(([, a], [, b]) => b - a);
    return (
      <main className="min-h-[100dvh] p-5 max-w-md mx-auto">
        <StatsTitle
          category={category}
          onCategoryChange={setCategory}
        />
        <div className="flex gap-1 mb-4 bg-amber-100/60 p-1 rounded-2xl">
          {(["day", "week", "month", "all"] as PeriodType[]).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setPeriodType(type);
                if (type !== "all") setCursor(new Date());
              }}
              className={`flex-1 py-2 rounded-xl text-xs font-semibold ${periodType === type ? "bg-white text-amber-900 shadow-sm" : "text-amber-600"}`}
            >
              {PERIOD_LABELS[type]}
            </button>
          ))}
        </div>
        <p className="mb-5 text-center text-xs font-semibold text-amber-600">
          {periodType === "all"
            ? "지금까지 작성한 운동 기록을 분석해요"
            : formatPeriod(periodType, cursor)}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div className="card p-4">
            <p className="text-xs text-amber-500">운동 기록</p>
            <p className="mt-1 text-3xl font-black text-amber-900">
              {filteredWorkouts.length}
              <span className="ml-1 text-sm">회</span>
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-amber-500">러닝 거리</p>
            <p className="mt-1 text-3xl font-black text-amber-900">
              {runningDistance.toFixed(1)}
              <span className="ml-1 text-sm">km</span>
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-amber-500">유산소 기록</p>
            <p className="mt-1 text-3xl font-black text-amber-900">
              {cardioRecords.length}
              <span className="ml-1 text-sm">회</span>
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-amber-500">유산소 시간</p>
            <p className="mt-1 text-2xl font-black text-amber-900">
              {cardioTotalSeconds > 0
                ? formatCardioDuration(cardioTotalSeconds)
                : "-"}
            </p>
          </div>
        </div>
        {workoutCounts.length > 0 && (
          <section className="card mt-4 p-5">
            <h2 className="font-black text-amber-900">운동 종류별 기록</h2>
            <div className="mt-4 space-y-3">
              {workoutCounts.map(({kind, label, count}) => (
                <div
                  key={kind}
                  className="flex justify-between text-sm"
                >
                  <span>{label}</span>
                  <b>{count}회</b>
                </div>
              ))}
            </div>
          </section>
        )}
        {gymCounts.length > 0 && (
          <section className="card mt-4 p-5">
            <h2 className="font-black text-amber-900">🧗 암장별 클라이밍</h2>
            <div className="mt-4 space-y-3">
              {gymCounts.map(([gym, count]) => (
                <div
                  key={gym}
                  className="flex justify-between gap-2 text-sm"
                >
                  <span className="min-w-0 truncate">{gym}</span>
                  <b className="shrink-0">{count}회</b>
                </div>
              ))}
            </div>
          </section>
        )}
        {featuredStrengthTrends.length > 0 && (
          <section className="mt-5">
            <div className="mb-3 px-1">
              <h2 className="text-sm font-bold text-amber-800">
                🏋️ 4대 운동 무게 추이
              </h2>
              <p className="mt-1 text-[11px] text-gray-400">
                같은 날 여러 세트는 가장 무거운 세트를 기준으로 최근 7회를
                보여줘요.
              </p>
            </div>
            <div className="space-y-3">
              {featuredStrengthTrends.map((trend) => (
                <StrengthTrendChart
                  key={trend.label}
                  {...trend}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    );
  }

  if (category === "food") {
    const diet = buildDietReport({foods: filteredFoods, workouts: []});
    const menuCounts = [
      ...filteredFoods
        .filter((food) => food.menu !== "기존 식단 태그")
        .reduce(
          (map, food) => map.set(food.menu, (map.get(food.menu) ?? 0) + 1),
          new Map<string, number>(),
        )
        .entries(),
    ]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    const tagCounts = [
      ...filteredFoods
        .flatMap((food) => food.tags ?? [])
        .reduce(
          (map, tag) => map.set(tag, (map.get(tag) ?? 0) + 1),
          new Map<FoodTag, number>(),
        )
        .entries(),
    ].sort((a, b) => b[1] - a[1]);
    return (
      <main className="min-h-[100dvh] p-5 max-w-md mx-auto">
        <StatsTitle
          category={category}
          onCategoryChange={setCategory}
        />
        <PeriodFilter
          periodType={periodType}
          title={periodTitle}
          isCurrentPeriod={isCurrentPeriod}
          onChangeType={setPeriodType}
          onChangeCursor={setCursor}
        />
        <FoodGoalSummary
          current={diet}
          previousFoods={previousFoods}
          goalMode={goalMode}
        />
        <DietBalance
          balance={diet.balance}
          totalMeals={diet.totalMeals}
          taggedMeals={diet.taggedMeals}
          tagOnlyRecords={diet.tagOnlyRecords}
        />
        <section>
          <h2 className="mb-3 text-sm font-bold text-amber-800">
            🍽️ {periodTitle} 자주 먹은 메뉴
          </h2>
          {menuCounts.length > 0 ? (
            <div className="card flex flex-wrap gap-2 p-4">
              {menuCounts.map(([menu, count], index) => (
                <span
                  key={menu}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold ${index === 0 ? "border-teal-300 bg-teal-50 text-teal-900" : "border-gray-200 bg-gray-50 text-gray-600"}`}
                >
                  {index === 0 && "🥇"}
                  {menu}
                  <small className="opacity-70">{count}회</small>
                </span>
              ))}
            </div>
          ) : (
            <div className="card p-6 text-center text-sm text-gray-500">
              선택한 기간에 식단 메뉴 기록이 없어요.
            </div>
          )}
        </section>
        {tagCounts.length > 0 && (
          <section className="mt-5">
            <h2 className="mb-3 text-sm font-bold text-amber-800">
              🏷️ {periodTitle} 식단 분류
            </h2>
            <div className="card flex flex-wrap gap-2 p-4">
              {tagCounts.map(([tag, count]) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-teal-100 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900"
                >
                  {FOOD_TAG_META[tag].emoji} {FOOD_TAG_META[tag].label}
                  <small className="opacity-70">{count}회</small>
                </span>
              ))}
            </div>
            <p className="mt-2 px-1 text-[11px] text-gray-400">
              기존 배변 기록에 남긴 식단 분류도 원래 기록 날짜로 포함돼요.
            </p>
          </section>
        )}
        <div className="mt-5">
          <FoodImpactSection
            entries={filtered}
            foods={allFoods}
            periodTitle={periodTitle}
          />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] p-5 max-w-md mx-auto">
      <StatsTitle
        category={category}
        onCategoryChange={setCategory}
      />

      <PeriodFilter
        periodType={periodType}
        title={periodTitle}
        isCurrentPeriod={isCurrentPeriod}
        onChangeType={setPeriodType}
        onChangeCursor={setCursor}
      />

      <div className="grid grid-cols-2 gap-3 mb-6">
        {[
          {label: "기록", value: count, unit: "회"},
          {
            label: "평균 유형",
            value: avgBristol || "-",
            unit: avgBristol ? "형" : "",
          },
          {
            label: "연속 기록",
            value: streak || "-",
            unit: streak ? "일" : "",
          },
          {
            label: "통증",
            value: painCount,
            unit: "회",
          },
          {
            label: "배변 없음",
            value: noBowelMovementDays,
            unit: "일",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="card min-w-0 p-4"
          >
            <p
              className="truncate text-xs text-amber-500 mb-1"
              title={stat.label}
            >
              {stat.label}
            </p>
            <p className="text-3xl font-black text-amber-900">
              {stat.value}
              <span className="text-base font-normal text-amber-600 ml-1">
                {stat.unit}
              </span>
            </p>
          </div>
        ))}
      </div>

      {periodType === "week" && (
        <WeeklyCountChart
          entries={filtered}
          cursor={cursor}
        />
      )}

      {periodType === "day" ? (
        <DailyBowelMealLink
          entries={filtered}
          foods={allFoods}
          // 그날 첫 배변의 직전 배변을 찾도록 전체 기록을 함께 넘긴다.
          history={allEntries}
          noBowelMovement={dayNoBowelMovement}
          noBowelMovementDates={noBowelMovementDates}
        />
      ) : (
        <FoodImpactSection
          entries={filtered}
          foods={allFoods}
          periodTitle={periodTitle}
        />
      )}

      <section className="mt-6">
        <h2 className="mb-3 text-sm font-bold text-amber-800">
          💪 운동 여부와 배변 상태
        </h2>
        {(() => {
          const workoutDays = new Set(
            filteredWorkouts.map((workout) => workout.workoutDate),
          );
          const withWorkout = filtered.filter((entry) =>
            workoutDays.has(
              new Date(entry.recordedAt).toLocaleDateString("en-CA", {
                timeZone: "Asia/Seoul",
              }),
            ),
          );
          const withoutWorkout = filtered.filter(
            (entry) =>
              !workoutDays.has(
                new Date(entry.recordedAt).toLocaleDateString("en-CA", {
                  timeZone: "Asia/Seoul",
                }),
              ),
          );
          const summary = (items: DiaryEntry[]) =>
            items.length
              ? `평균 ${(items.reduce((sum, item) => sum + item.bristolType, 0) / items.length).toFixed(1)}형 · 통증 ${Math.round((items.filter((item) => item.hasPain).length / items.length) * 100)}%`
              : "기록 없음";
          return (
            <div className="grid grid-cols-2 gap-3">
              <div className="card border border-sky-100 p-4">
                <p className="text-xs font-bold text-sky-700">운동한 날</p>
                <p className="mt-2 text-xs text-gray-600">
                  {summary(withWorkout)}
                </p>
              </div>
              <div className="card p-4">
                <p className="text-xs font-bold text-gray-600">
                  운동하지 않은 날
                </p>
                <p className="mt-2 text-xs text-gray-600">
                  {summary(withoutWorkout)}
                </p>
              </div>
            </div>
          );
        })()}
      </section>

      {periodType === "all" && (
        <section className="mt-8">
          <div className="mb-4">
            <p className="text-xs font-medium text-amber-500 tracking-widest uppercase mb-1">
              Insights
            </p>
            <h2 className="text-xl font-black text-amber-900">
              전체 기록 분석
            </h2>
          </div>
          <AnalysisView
            entries={allEntries}
            foods={allFoods}
            cycleEnabled={profile?.cycleEnabled ?? true}
          />
        </section>
      )}

      <div className="h-4" />
    </main>
  );
}
