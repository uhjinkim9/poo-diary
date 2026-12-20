"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useWorkouts } from "@/hooks/useWorkout";

export default function WorkoutStatsPage() {
  const { data: sessions = [] } = useWorkouts();
  const exercises = [...new Set(sessions.flatMap((session) => session.strengthSets.map((set) => set.exercise)))];
  const [selected, setSelected] = useState("");
  const [period, setPeriod] = useState<"30" | "90" | "all">("90");
  const cutoff = period === "all" ? "0000-01-01" : new Date(Date.now() - Number(period) * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
  const inRange = sessions.filter((session) => session.workoutDate >= cutoff);
  const points = useMemo(() => inRange.flatMap((session) => session.strengthSets.filter((set) => set.exercise === selected && set.weightKg != null).map((set) => ({ date: session.workoutDate, weight: set.weightKg! }))).reduce<Record<string, number>>((acc, item) => ({ ...acc, [item.date]: Math.max(acc[item.date] ?? 0, item.weight) }), {}), [inRange, selected]);
  const values = Object.entries(points).sort(([a], [b]) => a.localeCompare(b));
  const max = Math.max(1, ...values.map(([, weight]) => weight));
  const climbing = Array.from({ length: 10 }, (_, i) => inRange.flatMap((session) => session.climbingResults).filter((item) => item.level === i + 1).reduce((sum, item) => sum + item.successCount, 0));
  const gymSessions = inRange
    .filter((session) => session.kind === "climbing" && session.gymName?.trim())
    .sort((a, b) => b.workoutDate.localeCompare(a.workoutDate));
  return (
    <main className="min-h-[100dvh] max-w-md mx-auto p-5 pb-28">
      <header className="pt-10 pb-6">
        <Link href="/diary" className="text-sm text-amber-600">← 기록</Link>
        <p className="mt-4 text-xs font-bold tracking-widest text-sky-600">WORKOUT</p>
        <h1 className="text-3xl font-black text-amber-900">운동 경과</h1>
      </header>
      <div className="mb-4 flex gap-2">
        {(["30", "90", "all"] as const).map((value) => (
          <button key={value} onClick={() => setPeriod(value)} className={`rounded-full px-3 py-2 text-xs font-bold ${period === value ? "bg-sky-700 text-white" : "bg-sky-50 text-sky-700"}`}>
            {value === "all" ? "전체" : `최근 ${value}일`}
          </button>
        ))}
      </div>
      <section className="card p-5">
        <h2 className="font-black text-amber-900">🏋️ 무게 추이</h2>
        <select value={selected} onChange={(e) => setSelected(e.target.value)} className="mt-3 w-full rounded-xl border p-3 text-sm">
          <option value="">동작 선택</option>
          {exercises.map((exercise) => <option key={exercise} value={exercise}>{exercise}</option>)}
        </select>
        <div className="mt-5 flex h-40 items-end gap-2">
          {values.map(([date, weight]) => (
            <div key={date} className="flex flex-1 flex-col items-center">
              <span className="mb-1 text-[10px] font-bold">{weight}kg</span>
              <div className="w-full rounded-t bg-amber-700" style={{ height: `${(weight / max) * 110}px` }} />
              <span className="mt-1 text-[9px] text-gray-400">{date.slice(5)}</span>
            </div>
          ))}
        </div>
        {selected && !values.length && <p className="mt-4 text-xs text-gray-500">무게가 입력된 기록이 없어요.</p>}
      </section>
      <section className="card mt-4 p-5">
        <h2 className="font-black text-amber-900">🧗 레벨별 성공 횟수</h2>
        <div className="mt-4 space-y-2">
          {climbing.map((count, index) => (
            <div key={index} className="flex items-center gap-2 text-xs">
              <span className="w-8 font-bold text-sky-700">L{index + 1}</span>
              <div className="h-5 flex-1 overflow-hidden rounded bg-sky-50">
                <div className="h-full bg-sky-500" style={{ width: `${Math.min(100, count * 10)}%` }} />
              </div>
              <span className="w-8 text-right">{count}회</span>
            </div>
          ))}
        </div>
      </section>
      {gymSessions.length > 0 && (
        <section className="card mt-4 p-5">
          <h2 className="font-black text-amber-900">🧗 암장 기록</h2>
          <ul className="mt-3 space-y-2">
            {gymSessions.map((session) => (
              <li key={session.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="min-w-0 truncate font-bold text-sky-900">{session.gymName}</span>
                <span className="shrink-0 text-gray-400">
                  {session.workoutDate.slice(5)} · {session.climbingResults.reduce((sum, item) => sum + item.successCount, 0)}회
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
