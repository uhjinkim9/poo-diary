"use client";

import { useDiaryList } from "@/hooks/useDiary";
import { useFoodEntries } from "@/hooks/useFood";
import { useWorkouts } from "@/hooks/useWorkout";
import { FOOD_TAG_META, type DiaryEntry, type FoodEntry, type FoodTag } from "@poo-diary/shared";
import Link from "next/link";
import { useMemo, useState } from "react";

const koreaDate = (value: string) =>
  new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });

const MENU_CANDIDATES: Array<{
  menu: string;
  emoji: string;
  tags: FoodTag[];
}> = [
  { menu: "샤브샤브", emoji: "🥘", tags: ["vegetables", "water", "fiber"] },
  { menu: "나물 비빔밥", emoji: "🥗", tags: ["vegetables", "rice", "fiber"] },
  { menu: "두부 채소국", emoji: "🍲", tags: ["legumes", "vegetables", "soup"] },
  { menu: "연어 포케", emoji: "🐟", tags: ["fish", "vegetables", "rice"] },
  { menu: "오트밀 과일 볼", emoji: "🥣", tags: ["fiber", "fruits", "nuts"] },
  { menu: "요거트 과일 볼", emoji: "🍓", tags: ["dairy", "fermented", "fruits"] },
  { menu: "맑은 쌀국수", emoji: "🍜", tags: ["soup", "noodles", "vegetables"] },
];

type FoodRecommendation =
  | { kind: "ready"; menu: string; emoji: string; reason: string; detail: string }
  | { kind: "collecting"; detail: string };

function recommendationFor(
  entries: DiaryEntry[],
  foods: FoodEntry[],
  today: string,
): FoodRecommendation {
  const tagsByDay = new Map<string, Set<FoodTag>>();
  const addTags = (date: string, tags: FoodTag[]) => {
    const current = tagsByDay.get(date) ?? new Set<FoodTag>();
    tags.forEach((tag) => current.add(tag));
    tagsByDay.set(date, current);
  };

  foods.forEach((food) => addTags(koreaDate(food.recordedAt), food.tags ?? []));
  entries.forEach((entry) => addTags(koreaDate(entry.recordedAt), entry.foods ?? []));

  const bowelByDay = new Map<string, DiaryEntry[]>();
  entries.forEach((entry) => {
    const date = koreaDate(entry.recordedAt);
    bowelByDay.set(date, [...(bowelByDay.get(date) ?? []), entry]);
  });

  const scores = new Map<FoodTag, { count: number; stability: number }>();
  tagsByDay.forEach((tags, date) => {
    const bowelEntries = bowelByDay.get(date);
    if (!bowelEntries?.length) return;
    const average = bowelEntries.reduce((sum, entry) => sum + entry.bristolType, 0) / bowelEntries.length;
    const painRate = bowelEntries.filter((entry) => entry.hasPain).length / bowelEntries.length;
    const stability = Math.max(0, 1 - Math.abs(average - 4) / 3) * (1 - painRate);
    tags.forEach((tag) => {
      const current = scores.get(tag) ?? { count: 0, stability: 0 };
      scores.set(tag, { count: current.count + 1, stability: current.stability + stability });
    });
  });

  const reliableTags = [...scores.entries()]
    .filter(([, value]) => value.count >= 3)
    .map(([tag, value]) => ({ tag, count: value.count, score: value.stability / value.count }))
    .filter((value) => value.score >= 0.72)
    .sort((left, right) => right.score - left.score || right.count - left.count);

  if (!reliableTags.length) {
    return {
      kind: "collecting",
      detail: "식단 태그와 배변 기록이 같은 날 3번 이상 쌓이면, 내 기록에 맞춘 메뉴를 추천해 드릴게요.",
    };
  }

  const reliableSet = new Set(reliableTags.map((item) => item.tag));
  const candidate = MENU_CANDIDATES
    .map((item) => ({ ...item, matches: item.tags.filter((tag) => reliableSet.has(tag)) }))
    .filter((item) => item.matches.length > 0)
    .sort((left, right) => right.matches.length - left.matches.length)[0];
  const picked = candidate ?? { menu: "채소 곁들인 한 끼", emoji: "🥗", tags: [], matches: [reliableTags[0].tag] };
  const matchedLabels = picked.matches.slice(0, 2).map((tag) => FOOD_TAG_META[tag].label);
  const templates = [
    `${matchedLabels.join("·")}을 챙긴 날에 배변 컨디션이 더 안정적이었어요.`,
    `내 기록에서 ${matchedLabels.join("·")} 조합은 편안한 날과 자주 함께했어요.`,
    `${matchedLabels.join("·")}을 먹은 날의 통증과 불편감이 비교적 적었어요.`,
  ];
  const templateIndex = Number(today.replaceAll("-", "")) % templates.length;
  return {
    kind: "ready",
    menu: picked.menu,
    emoji: picked.emoji,
    reason: templates[templateIndex],
    detail: "의학적 진단이 아닌, 내가 기록한 식단과 배변의 같은 날 경향이에요.",
  };
}

export default function HomePage() {
  const { data: entries = [] } = useDiaryList();
  const { data: foods = [] } = useFoodEntries();
  const { data: workouts = [] } = useWorkouts();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(today);
  const calendar = (() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const offset = new Date(year, month, 1).getDay();
    const count = new Date(year, month + 1, 0).getDate();
    return { year, month, cells: Array.from({ length: offset + count }, (_, index) => index < offset ? null : `${year}-${String(month + 1).padStart(2, "0")}-${String(index - offset + 1).padStart(2, "0")}`) };
  })();
  const bowelDates = new Set(entries.map((entry) => new Date(entry.recordedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" })));
  const workoutDates = new Set(workouts.map((workout) => workout.workoutDate));
  const foodDates = new Set(foods.map((food) => new Date(food.recordedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" })));
  const selectedEntries = entries.filter((entry) => new Date(entry.recordedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }) === selectedDate);
  const selectedWorkouts = workouts.filter((workout) => workout.workoutDate === selectedDate);
  const selectedFoods = foods.filter((food) => new Date(food.recordedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }) === selectedDate && food.menu !== "기존 식단 태그");
  const recommendation = useMemo(
    () => recommendationFor(entries, foods, today),
    [entries, foods, today],
  );

  return (
    <main className="min-h-[100dvh] flex flex-col p-5 max-w-md mx-auto">
      {/* 헤더 */}
      <header className="pt-10 pb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-amber-500 tracking-widest uppercase mb-1">
              My Health Log
            </p>
            <h1 className="text-4xl font-black text-amber-900">
              Poo Diary <span className="inline-block animate-bounce">💩</span>
            </h1>
          </div>
          <Link
            href="/profile"
            aria-label="내 정보 열기"
            className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-100 bg-white text-lg shadow-sm transition-transform active:scale-95"
          >
            👤
          </Link>
        </div>
      </header>

      <section className={`mb-4 rounded-3xl border p-4 ${recommendation.kind === "ready" ? "border-teal-100 bg-teal-50/70" : "border-amber-100 bg-amber-50/60"}`}>
        <p className="text-xs font-bold tracking-widest text-teal-700">TODAY&apos;S FOOD IDEA</p>
        {recommendation.kind === "ready" ? <><h2 className="mt-1 text-lg font-black text-teal-950">오늘은 {recommendation.emoji} {recommendation.menu} 어때요?</h2><p className="mt-2 text-sm leading-relaxed text-teal-900">{recommendation.reason}</p><p className="mt-2 text-[11px] text-teal-700/70">{recommendation.detail}</p><Link href="/food" className="mt-3 inline-block text-xs font-bold text-teal-700 underline underline-offset-2">식단 기록하기 →</Link></> : <><h2 className="mt-1 text-base font-black text-amber-900">나만의 식단 추천을 준비하고 있어요</h2><p className="mt-2 text-sm leading-relaxed text-amber-800">{recommendation.detail}</p></>}
      </section>

      <section className="card mb-6 p-4">
        <div className="mb-3 flex items-center justify-between">
          <button aria-label="이전 달" onClick={() => setCursor((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))} className="px-2 text-xl text-amber-900">‹</button>
          <h2 className="font-black text-amber-900">{calendar.year}년 {calendar.month + 1}월</h2>
          <button aria-label="다음 달" onClick={() => setCursor((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))} className="px-2 text-xl text-amber-900">›</button>
        </div>
        <div className="grid grid-cols-7 text-center text-[10px] font-bold text-gray-400">{"일월화수목금토".split("").map((day) => <span key={day}>{day}</span>)}</div>
        <div className="mt-2 grid grid-cols-7 gap-y-1">{calendar.cells.map((date, index) => date ? <button key={date} type="button" onClick={() => setSelectedDate(date)} aria-label={`${date}${date === today ? " 오늘" : ""}`} className={`relative mx-auto grid h-9 w-9 place-items-center rounded-full text-xs ${date === selectedDate ? "ring-2 ring-amber-500 ring-offset-1 font-black text-amber-900" : "text-gray-600"}`}>{date.slice(-2).replace(/^0/, "")}{(bowelDates.has(date) || workoutDates.has(date) || foodDates.has(date)) && <span className="absolute bottom-0.5 flex gap-0.5" aria-hidden="true">{bowelDates.has(date) && <i className="h-1.5 w-1.5 rounded-full bg-amber-800" />}{workoutDates.has(date) && <i className="h-1.5 w-1.5 rounded-full bg-sky-400" />}{foodDates.has(date) && <i className="h-1.5 w-1.5 rounded-full bg-teal-500" />}</span>}</button> : <span key={index} />)}</div>
        <div className="mt-4 border-t border-amber-100 pt-3"><div className="flex items-center justify-between"><p className="text-sm font-black text-amber-900">{selectedDate}</p><span className="text-xs text-gray-400">선택한 날짜</span></div>
          <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("poo-diary:open-quick-record", { detail: { date: selectedDate } }))} className="mt-3 w-full rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm font-bold text-amber-800">＋ 새로운 기록</button>
          {(selectedEntries.length > 0 || selectedWorkouts.length > 0 || selectedFoods.length > 0) && <ul className="mt-3 space-y-2">{selectedEntries.map((entry) => <li key={entry.id}><Link href={`/diary/${entry.id}/edit?from=home`} className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50/70 px-3 py-2.5 text-sm text-amber-950 transition-colors active:bg-amber-100"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-amber-800 text-sm">💩</span><span className="flex-1 font-semibold">배변 · {entry.bristolType}형</span><span className="text-xs text-amber-500">수정 ›</span></Link></li>)}{selectedWorkouts.map((workout) => { const meta = { strength: { label: "헬스", icon: "🏋️" }, climbing: { label: "클라이밍", icon: "🧗" }, running: { label: "러닝", icon: "🏃" }, walking: { label: "걷기", icon: "🚶" }, cycling: { label: "자전거", icon: "🚴" }, swimming: { label: "수영", icon: "🏊" }, yoga: { label: "요가", icon: "🧘" }, pilates: { label: "필라테스", icon: "🤸" }, "ball-sports": { label: "구기 운동", icon: "🏸" }, other: { label: "기타", icon: "📝" } }[workout.kind] ?? { label: "운동", icon: "💪" }; return <li key={workout.id}><Link href={`/day/${selectedDate}?focus=workout&from=home`} className="flex items-center gap-3 rounded-xl border border-sky-100 bg-sky-50/70 px-3 py-2.5 text-sm text-sky-950 transition-colors active:bg-sky-100"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-sky-600 text-sm">{meta.icon}</span><span className="flex-1 font-semibold">운동 · {meta.label}</span><span className="text-xs text-sky-600">수정 ›</span></Link></li>; })}{selectedFoods.map((food) => <li key={food.id}><Link href={`/food/${food.id}/edit?from=home`} className="flex items-center gap-3 rounded-xl border border-teal-100 bg-teal-50/70 px-3 py-2.5 text-sm text-teal-950 transition-colors active:bg-teal-100"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-teal-600 text-sm">🍽️</span><span className="flex-1 truncate font-semibold">식단 · {food.menu}</span><span className="text-xs text-teal-600">수정 ›</span></Link></li>)}</ul>}
        </div>
      </section>

    </main>
  );
}
