"use client";

import { useDiaryList } from "@/hooks/useDiary";
import { useWorkouts } from "@/hooks/useWorkout";
import Link from "next/link";
import { useState } from "react";

const TIPS = [
  "4형이 가장 이상적인 형태예요 💩",
  "매일 기록하면 건강 패턴을 파악할 수 있어요",
  "수분을 충분히 섭취하면 도움이 돼요",
  "갈색이 가장 정상적인 색상이에요",
];

export default function HomePage() {
  const { data: entries = [] } = useDiaryList();
  const { data: workouts = [] } = useWorkouts();
  const tip = TIPS[new Date().getDate() % TIPS.length];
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
  const selectedEntries = entries.filter((entry) => new Date(entry.recordedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }) === selectedDate);
  const selectedWorkouts = workouts.filter((workout) => workout.workoutDate === selectedDate);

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

      {/* 팀 카드 */}
      <div className="card p-4 mb-6 bg-gradient-to-r from-amber-50 to-orange-50">
        <p className="text-xs font-semibold text-amber-500 mb-1">오늘의 팁</p>
        <p className="text-sm text-amber-800">{tip}</p>
      </div>

      <section className="card mb-6 p-4">
        <div className="mb-3 flex items-center justify-between">
          <button aria-label="이전 달" onClick={() => setCursor((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))} className="px-2 text-xl text-amber-900">‹</button>
          <h2 className="font-black text-amber-900">{calendar.year}년 {calendar.month + 1}월</h2>
          <button aria-label="다음 달" onClick={() => setCursor((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))} className="px-2 text-xl text-amber-900">›</button>
        </div>
        <div className="grid grid-cols-7 text-center text-[10px] font-bold text-gray-400">{"일월화수목금토".split("").map((day) => <span key={day}>{day}</span>)}</div>
        <div className="mt-2 grid grid-cols-7 gap-y-1">{calendar.cells.map((date, index) => date ? <button key={date} type="button" onClick={() => setSelectedDate(date)} aria-label={`${date}${date === today ? " 오늘" : ""}`} className={`relative mx-auto grid h-9 w-9 place-items-center rounded-full text-xs ${date === selectedDate ? "ring-2 ring-amber-500 ring-offset-1 font-black text-amber-900" : "text-gray-600"}`}>{date.slice(-2).replace(/^0/, "")}{(bowelDates.has(date) || workoutDates.has(date)) && <span className="absolute bottom-0.5 flex gap-0.5" aria-hidden="true">{bowelDates.has(date) && <i className="h-1.5 w-1.5 rounded-full bg-amber-800" />}{workoutDates.has(date) && <i className="h-1.5 w-1.5 rounded-full bg-yellow-400" />}</span>}</button> : <span key={index} />)}</div>
        <div className="mt-4 border-t border-amber-100 pt-3"><div className="flex items-center justify-between"><p className="text-sm font-black text-amber-900">{selectedDate}</p><span className="text-xs text-gray-400">선택한 날짜</span></div>
          <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("poo-diary:open-quick-record", { detail: { date: selectedDate } }))} className="mt-3 w-full rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm font-bold text-amber-800">＋ 새로운 기록</button>
          {(selectedEntries.length > 0 || selectedWorkouts.length > 0) && <ul className="mt-3 space-y-2">{selectedEntries.map((entry) => <li key={entry.id}><Link href={`/diary/${entry.id}/edit`} className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50/70 px-3 py-2.5 text-sm text-amber-950 transition-colors active:bg-amber-100"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-amber-800 text-sm">💩</span><span className="flex-1 font-semibold">배변 · {entry.bristolType}형</span><span className="text-xs text-amber-500">수정 ›</span></Link></li>)}{selectedWorkouts.map((workout) => { const meta = workout.kind === "strength" ? { label: "헬스", icon: "🏋️" } : workout.kind === "climbing" ? { label: "클라이밍", icon: "🧗" } : workout.kind === "running" ? { label: "러닝", icon: "🏃" } : { label: "기타", icon: "📝" }; return <li key={workout.id}><Link href={`/day/${selectedDate}?focus=workout`} className="flex items-center gap-3 rounded-xl border border-violet-100 bg-violet-50/70 px-3 py-2.5 text-sm text-violet-950 transition-colors active:bg-violet-100"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-violet-600 text-sm">{meta.icon}</span><span className="flex-1 font-semibold">운동 · {meta.label}</span><span className="text-xs text-violet-500">수정 ›</span></Link></li>; })}</ul>}
        </div>
      </section>

      {/* 브리스톨 차트 미니 가이드 */}
      <div className="card p-4">
        <p className="text-xs font-bold text-amber-700 mb-3">
          💩 브리스톨 체크
        </p>
        <div className="grid grid-cols-7 gap-1">
          {["🪨", "🟤", "💪", "✨", "💧", "🌊", "🚿"].map((e, i) => (
            <div key={i} className="flex flex-col items-center">
              <span className="text-lg">{e}</span>
              <span className="text-[10px] text-amber-600 font-bold">
                {i + 1}
              </span>
            </div>
          ))}
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-[10px] text-gray-400">변비</span>
          <span className="text-[10px] text-amber-600 font-medium">
            ← 이상적 (4형) →
          </span>
          <span className="text-[10px] text-gray-400">설사</span>
        </div>
      </div>
    </main>
  );
}
