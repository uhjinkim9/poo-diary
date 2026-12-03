"use client";

import { useDiaryList } from "@/hooks/useDiary";
import { useFoodEntries } from "@/hooks/useFood";
import { useWorkouts } from "@/hooks/useWorkout";
import Link from "next/link";
import { useState } from "react";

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
