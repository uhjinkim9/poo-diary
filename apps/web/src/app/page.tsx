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

const LEVELS = [
  { min: 0, emoji: "🌱", label: "새싹", desc: "첫 발걸음!" },
  { min: 5, emoji: "💧", label: "수련생", desc: "기록 5개 달성" },
  { min: 15, emoji: "💪", label: "열심이", desc: "기록 15개 달성" },
  { min: 30, emoji: "⭐", label: "장인", desc: "기록 30개 달성" },
  { min: 60, emoji: "🏆", label: "전설", desc: "기록 60개 달성" },
];

function calcLevel(count: number) {
  let lv = LEVELS[0];
  for (const l of LEVELS) {
    if (count >= l.min) lv = l;
  }
  const next = LEVELS[LEVELS.indexOf(lv) + 1];
  return { ...lv, next, count };
}

function calcBestStreak(recordedDates: string[]): number {
  const days = Array.from(
    new Set(
      recordedDates.map((value) => {
        const date = new Date(value);
        return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) /
          86_400_000;
      }),
    ),
  ).sort((a, b) => a - b);

  let best = 0;
  let current = 0;
  let previous: number | undefined;
  for (const day of days) {
    current = previous !== undefined && day === previous + 1 ? current + 1 : 1;
    best = Math.max(best, current);
    previous = day;
  }
  return best;
}

export default function HomePage() {
  const { data: entries = [] } = useDiaryList();
  const { data: workouts = [] } = useWorkouts();
  const [cursor, setCursor] = useState(() => new Date());
  const lv = calcLevel(entries.length);
  const bestStreak = calcBestStreak(entries.map((entry) => entry.recordedAt));
  const tip = TIPS[new Date().getDate() % TIPS.length];
  const calendar = (() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const offset = new Date(year, month, 1).getDay();
    const count = new Date(year, month + 1, 0).getDate();
    return { year, month, cells: Array.from({ length: offset + count }, (_, index) => index < offset ? null : `${year}-${String(month + 1).padStart(2, "0")}-${String(index - offset + 1).padStart(2, "0")}`) };
  })();
  const datesWithEntries = new Set([
    ...entries.map((entry) => new Date(entry.recordedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" })),
    ...workouts.map((workout) => workout.workoutDate),
  ]);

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
        <div className="mt-2 grid grid-cols-7 gap-y-1">{calendar.cells.map((date, index) => date ? <Link key={date} href={`/day/${date}`} className={`mx-auto grid h-9 w-9 place-items-center rounded-full text-xs ${datesWithEntries.has(date) ? "bg-amber-100 font-black text-amber-900" : "text-gray-600"}`}>{date.slice(-2).replace(/^0/, "")}</Link> : <span key={index} />)}</div>
        <p className="mt-3 text-center text-[10px] text-gray-400">날짜를 누르면 배변 · 운동 · 식단 기록을 함께 볼 수 있어요.</p>
      </section>

      {/* 퀘 이모지 그리드 */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="card p-4 flex flex-col items-center gap-1">
          <span className="text-2xl">{lv.emoji}</span>
          <span className="text-xs font-bold text-amber-700">{lv.label}</span>
          {lv.next ? (
            <span className="text-[10px] text-gray-400">
              {lv.next.min - lv.count}개 더
            </span>
          ) : (
            <span className="text-[10px] text-amber-500">최고 레벨!</span>
          )}
        </div>
        {[
          { emoji: "📊", label: "통계", value: undefined, href: "/stats" },
          {
            emoji: "🏆",
            label: "최고 연속",
            value: `${bestStreak}일`,
            href: "/stats",
          },
        ].map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="card p-4 flex flex-col items-center gap-1 active:scale-95 transition-transform"
          >
            <span className="text-2xl">{item.emoji}</span>
            <span className="text-xs font-medium text-amber-700">
              {item.label}
            </span>
            {item.value && (
              <span className="text-[10px] font-bold text-amber-500">
                {item.value}
              </span>
            )}
          </Link>
        ))}
      </div>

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
