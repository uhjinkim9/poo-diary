"use client";

import React from "react";
import {useDiaryList} from "@/hooks/useDiary";
import type {
  DiaryEntry,
  FoodEntry,
  FoodTag,
  InBodyRecord,
  StoolColor,
  WorkoutSession,
} from "@poo-diary/shared";
import {FOOD_TAG_META, cardioRecordSummary} from "@poo-diary/shared";
import Link from "next/link";
import {useMemo, useState} from "react";
import {useWorkouts} from "@/hooks/useWorkout";
import {useFoodEntries} from "@/hooks/useFood";
import {useInBody} from "@/hooks/useInBody";
import {InBodySummary} from "@/components/inbody/InBodySummary";

const COLOR_SWATCHES: Record<StoolColor, string> = {
  brown: "#8B4513",
  tan: "#C8922A",
  "dark-brown": "#3E1A08",
  yellow: "#F4D03F",
  green: "#27AE60",
  red: "#C0392B",
  black: "#1A1A1A",
};

const BRISTOL_EMOJIS: Record<number, string> = {
  1: "🪨",
  2: "🟤",
  3: "💪",
  4: "✨",
  5: "💧",
  6: "🌊",
  7: "🚿",
};

function EntryCard({entry}: {entry: DiaryEntry}) {
  const date = new Date(entry.recordedAt);
  return (
    <li>
      <div className="card p-4 flex gap-4 items-start">
        <div
          className="w-10 h-10 rounded-2xl flex-shrink-0 mt-0.5 shadow-inner"
          style={{backgroundColor: COLOR_SWATCHES[entry.color]}}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-base font-bold text-amber-900">
              {BRISTOL_EMOJIS[entry.bristolType]} {entry.bristolType}유형
            </span>
            <div className="flex items-center gap-2 flex-shrink-0">
              {entry.hasPain && (
                <span className="text-xs bg-red-50 text-red-500 border border-red-100 px-2 py-0.5 rounded-full">
                  통증 있음
                </span>
              )}
              <Link
                href={`/diary/${entry.id}/edit?from=diary`}
                aria-label="기록 수정"
                className="text-xs text-amber-600 border border-amber-200 rounded-full px-2 py-0.5 hover:bg-amber-50"
              >
                수정
              </Link>
            </div>
          </div>
          <p className="text-xs text-amber-500 mb-1">
            {date.toLocaleDateString("ko-KR", {
              month: "long",
              day: "numeric",
              weekday: "short",
            })}{" "}
            {date.toLocaleTimeString("ko-KR", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
          {entry.memo && (
            <p className="text-xs text-gray-500 truncate">{entry.memo}</p>
          )}
        </div>
      </div>
    </li>
  );
}

function WorkoutSummaryCard({workouts}: {workouts: WorkoutSession[]}) {
  const strength = workouts.find((workout) => workout.kind === "strength");
  const climbing = workouts.find((workout) => workout.kind === "climbing");
  const running = workouts.find((workout) => workout.kind === "running");
  const volleyball = workouts.find((workout) => workout.kind === "volleyball");
  const cardio = workouts.find((workout) => workout.kind === "cardio");
  const simpleSessions = workouts.filter((workout) =>
    [
      "walking",
      "cycling",
      "swimming",
      "yoga",
      "pilates",
      "ball-sports",
      "other",
    ].includes(workout.kind),
  );
  const exercises = strength
    ? [...new Set(strength.strengthSets.map((set) => set.exercise))]
    : [];
  const climbed =
    climbing?.climbingResults.filter((result) => result.successCount > 0) ?? [];
  return (
    <li>
      <div className="card border border-sky-100 bg-sky-50/40 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-bold text-sky-950">💪 운동 기록</span>
          <Link
            href={`/day/${workouts[0].workoutDate}?focus=workout&from=diary`}
            className="rounded-full border border-sky-200 px-2 py-0.5 text-xs text-sky-700"
          >
            수정
          </Link>
        </div>
        {strength && (
          <p className="mt-2 text-xs text-sky-900">
            🏋️ {strength.bodyParts.join(" · ") || "웨이트"}
            {exercises.length ? ` · ${exercises.join(", ")}` : ""}
            {strength.strengthSets.length
              ? ` · ${strength.strengthSets.length}세트`
              : ""}
          </p>
        )}
        {climbed.length > 0 && (
          <p className="mt-1 text-xs text-sky-900">
            🧗{climbing?.gymName ? ` ${climbing.gymName} ·` : ""}{" "}
            {climbed
              .map((result) => `L${result.level} ${result.successCount}회`)
              .join(" · ")}
          </p>
        )}
        {climbing && climbed.length === 0 && (
          <p className="mt-1 text-xs text-sky-900">
            🧗 클라이밍{climbing.gymName ? ` · ${climbing.gymName}` : ""} · 레벨
            기록 없음
          </p>
        )}
        {running && (
          <p className="mt-1 text-xs text-sky-900">
            🏃 러닝
            {running.running?.distanceKm != null
              ? ` · ${running.running.distanceKm}km`
              : ""}
            {running.running?.pace ? ` · ${running.running.pace}/km` : ""}
          </p>
        )}
        {volleyball && (
          <p className="mt-1 text-xs text-sky-900">
            🏐 배구
            {volleyball.volleyball?.durationMinutes != null
              ? ` · ${volleyball.volleyball.durationMinutes}분`
              : ""}
            {volleyball.volleyball?.score ? ` · ${volleyball.volleyball.score}` : ""}
            {volleyball.volleyball?.position ? ` · ${volleyball.volleyball.position}` : ""}
          </p>
        )}
        {cardio &&
          (cardio.cardioRecords?.length ? (
            cardio.cardioRecords.map((record, index) => (
              <p
                key={record.id ?? `${record.machine}-${index}`}
                className="mt-1 text-xs text-sky-900"
              >
                🔥 유산소 · {cardioRecordSummary(record)}
              </p>
            ))
          ) : (
            <p className="mt-1 text-xs text-sky-900">
              🔥 유산소 · 기구 기록 없음
            </p>
          ))}
        {simpleSessions.map((workout) => {
          const meta: Record<WorkoutSession["kind"], string> = {
            strength: "🏋️ 웨이트",
            climbing: "🧗 클라이밍",
            running: "🏃 러닝",
            cardio: "🔥 유산소",
            walking: "🚶 걷기",
            cycling: "🚴 자전거",
            swimming: "🏊 수영",
            yoga: "🧘 요가",
            pilates: "🤸 필라테스",
            "ball-sports": "🏸 구기 운동",
            volleyball: "🏐 배구",
            other: "📝 기타",
          };
          return (
            <p
              key={workout.id}
              className="mt-1 text-xs text-sky-900"
            >
              {meta[workout.kind]}
              {workout.note ? ` · ${workout.note}` : ""}
            </p>
          );
        })}
      </div>
    </li>
  );
}

function FoodSummaryCard({foods}: {foods: FoodEntry[]}) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const editableFoods = foods.filter((food) => food.menu !== "기존 식단 태그");
  const editableFoodGroups = Array.from(
    editableFoods.reduce((map, food) => {
      const key = food.mealGroupId ?? food.id;
      const group = map.get(key) ?? {id: food.id, menus: new Set<string>()};
      group.menus.add(food.menu);
      map.set(key, group);
      return map;
    }, new Map<string, {id: string; menus: Set<string>}>()),
  ).map(([, group]) => ({...group, label: [...group.menus].join(", ")}));
  const rows = Array.from(
    foods.reduce((map, food) => {
      const key = food.recordedAt;
      const row = map.get(key) ?? {
        recordedAt: food.recordedAt,
        tags: new Set<FoodTag>(),
        menus: new Set<string>(),
      };
      for (const tag of food.tags ?? []) row.tags.add(tag);
      if (food.menu !== "기존 식단 태그") row.menus.add(food.menu);
      map.set(key, row);
      return map;
    }, new Map<string, {recordedAt: string; tags: Set<FoodTag>; menus: Set<string>}>()),
  ).map(([, row]) => ({
    ...row,
    summary: [
      [...row.tags].map((tag) => FOOD_TAG_META[tag].label).join(", "),
      [...row.menus].join(", "),
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  return (
    <li>
      <div className="card border border-emerald-100 bg-emerald-50/40 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-base font-bold text-emerald-950">
            🍽️ 식단 기록
          </span>
          <button
            type="button"
            onClick={() => setIsPickerOpen(true)}
            className="rounded-full border border-emerald-200 px-2 py-0.5 text-xs text-emerald-700"
          >
            수정
          </button>
        </div>
        <ul className="mt-2 space-y-1">
          {rows.map((row) => (
            <li
              key={row.recordedAt}
              className="flex justify-between gap-2 text-xs text-emerald-900"
            >
              <span className="truncate">{row.summary}</span>
              <span className="shrink-0 text-emerald-600">
                {new Date(row.recordedAt).toLocaleTimeString("ko-KR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {isPickerOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end bg-black/30"
          role="dialog"
          aria-modal="true"
          aria-label="수정할 식단 기록 선택"
        >
          <button
            type="button"
            className="absolute inset-0"
            aria-label="닫기"
            onClick={() => setIsPickerOpen(false)}
          />
          <div className="relative w-full rounded-t-3xl bg-white p-5 pb-8 shadow-2xl">
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-gray-200" />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-black text-amber-900">수정할 식단 선택</h2>
              <button
                type="button"
                onClick={() => setIsPickerOpen(false)}
                className="text-sm text-gray-400"
              >
                닫기
              </button>
            </div>
            <ul className="space-y-2">
              {editableFoodGroups.map((group) => (
                <li key={group.id}>
                  <Link
                    href={`/food/${group.id}/edit?from=diary`}
                    className="flex items-center justify-between rounded-2xl border border-teal-100 bg-teal-50/50 px-4 py-3 text-sm font-semibold text-teal-950"
                  >
                    <span className="truncate">{group.label}</span>
                    <span className="ml-3 shrink-0 text-xs text-teal-700">
                      수정 ›
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {editableFoodGroups.length === 0 && (
              <p className="py-5 text-center text-sm text-gray-500">
                수정할 메뉴 기록이 없어요.
              </p>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

export default function DiaryListPage() {
  const {data: entries, isLoading, isError} = useDiaryList();
  const {data: workouts = []} = useWorkouts();
  const {data: foods = []} = useFoodEntries();
  const {
    data: measurements,
    isLoading: isInBodyLoading,
    isError: isInBodyError,
  } = useInBody();
  const [visibleDateCount, setVisibleDateCount] = useState(14);
  const groupedDates = useMemo(() => {
    const keyOf = (recordedAt: string) =>
      new Date(recordedAt).toLocaleDateString("en-CA", {
        timeZone: "Asia/Seoul",
      });
    const groups = new Map<
      string,
      {
        date: string;
        entries: DiaryEntry[];
        workouts: WorkoutSession[];
        foods: FoodEntry[];
        inBody: InBodyRecord[];
      }
    >();
    const groupFor = (date: string) => {
      const current = groups.get(date) ?? {
        date,
        entries: [],
        workouts: [],
        foods: [],
        inBody: [],
      };
      groups.set(date, current);
      return current;
    };
    for (const entry of entries ?? [])
      groupFor(keyOf(entry.recordedAt)).entries.push(entry);
    for (const workout of workouts)
      groupFor(workout.workoutDate).workouts.push(workout);
    for (const food of foods) groupFor(keyOf(food.recordedAt)).foods.push(food);
    for (const record of measurements ?? [])
      groupFor(keyOf(record.measuredAt)).inBody.push(record);
    return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [entries, workouts, foods, measurements]);
  const visibleGroups = groupedDates.slice(0, visibleDateCount);

  return (
    <main className="min-h-[100dvh] p-5 max-w-md mx-auto">
      <header className="pt-10 pb-6 flex items-end justify-between">
        <div>
          <p className="text-xs font-medium text-amber-500 tracking-widest uppercase mb-1">
            History
          </p>
          <h1 className="text-3xl font-black text-amber-900">기록 목록</h1>
        </div>
      </header>
      {(isLoading || isInBodyLoading) && (
        <div className="flex flex-col items-center gap-3 mt-24 text-amber-600">
          <span className="text-4xl animate-bounce">💩</span>
          <p className="text-sm">불러오는 중...</p>
        </div>
      )}

      {isError && (
        <div className="card p-6 text-center text-red-400 mt-8">
          <p className="text-3xl mb-2">⚠️</p>
          <p className="text-sm">데이터를 불러오지 못했어요.</p>
        </div>
      )}

      {isInBodyError && (
        <p
          role="alert"
          className="mb-3 text-sm text-red-700"
        >
          인바디 기록을 불러오지 못했어요.
        </p>
      )}
      {!isLoading &&
        !isInBodyLoading &&
        !isError &&
        !isInBodyError &&
        groupedDates.length === 0 && (
          <div className="flex flex-col items-center gap-3 mt-24 text-amber-600">
            <span className="text-5xl">💩</span>
            <p className="font-semibold">첫 기록을 남겨보세요!</p>
            <Link
              href="/diary/new"
              className="btn-primary px-6 py-2 text-sm"
            >
              지금 기록하기
            </Link>
          </div>
        )}

      {!isLoading && !isError && groupedDates.length > 0 && (
        <>
          <p className="text-xs text-amber-500 mb-3">
            배변 {entries?.length ?? 0}개 · 운동 {workouts.length}개 · 식단{" "}
            {foods.length}개 · 인바디 {measurements?.length ?? 0}개
          </p>
          <ul className="flex flex-col gap-3">
            {visibleGroups.map((group) => (
              <React.Fragment key={group.date}>
                <li className="flex items-center gap-3 py-1">
                  <span className="flex-1 h-px bg-amber-100" />
                  <span className="text-[11px] font-semibold text-amber-400 whitespace-nowrap">
                    <Link href={`/day/${group.date}`}>
                      {new Date(`${group.date}T12:00:00`).toLocaleDateString(
                        "ko-KR",
                        {year: "numeric", month: "long", day: "numeric"},
                      )}
                    </Link>
                  </span>
                  <span className="flex-1 h-px bg-amber-100" />
                </li>
                {group.entries.map((entry) => (
                  <EntryCard
                    key={entry.id}
                    entry={entry}
                  />
                ))}
                {group.workouts.length > 0 && (
                  <WorkoutSummaryCard workouts={group.workouts} />
                )}
                {group.foods.length > 0 && (
                  <FoodSummaryCard foods={group.foods} />
                )}
                {group.inBody.length > 0 && (
                  <li>
                    <InBodySummary records={group.inBody} />
                  </li>
                )}
              </React.Fragment>
            ))}
          </ul>
          {groupedDates.length > visibleDateCount && (
            <button
              type="button"
              onClick={() => setVisibleDateCount((count) => count + 14)}
              className="mt-5 w-full rounded-xl border border-amber-200 bg-amber-50 py-3 text-sm font-bold text-amber-800"
            >
              이전 기록 더 보기 ({groupedDates.length - visibleDateCount}일)
            </button>
          )}
        </>
      )}
    </main>
  );
}
