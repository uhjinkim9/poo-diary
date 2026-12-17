"use client";

import { useDiaryList } from "@/hooks/useDiary";
import { useFoodEntries } from "@/hooks/useFood";
import { useWorkouts } from "@/hooks/useWorkout";
import { calcFoodCorrelations, FOOD_EFFECT_WINDOW } from "@/lib/foodCorrelation";
import { FOOD_TAG_META, type DiaryEntry, type FoodEntry, type FoodTag } from "@poo-diary/shared";
import {
  KoreanCalendar,
  type CalendarEvent,
  type CalendarSource,
  type CalendarTheme,
} from "calendar-mercury-lab";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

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

const HEALTH_CALENDARS: CalendarSource[] = [
  { id: "bowel", name: "배변", color: "#a4510d" },
  { id: "workout", name: "운동", color: "#63b5d8" },
  { id: "food", name: "식단", color: "#55a995" },
];

const HEALTH_CALENDAR_THEME: CalendarTheme = {
  "--kc-bg": "#fffdf9",
  "--kc-surface": "#fffdf9",
  "--kc-border": "#f4e4c5",
  "--kc-text": "#783707",
  "--kc-text-muted": "#907969",
  "--kc-primary": "#a4510d",
  "--kc-primary-light": "#fff2df",
  "--kc-holiday": "#df6259",
  "--kc-today-bg": "#fff7eb",
  "--kc-weekend": "#63b5d8",
};

const workoutLabel: Record<string, { label: string; icon: string }> = {
  strength: { label: "헬스", icon: "🏋️" }, climbing: { label: "클라이밍", icon: "🧗" }, running: { label: "러닝", icon: "🏃" }, walking: { label: "걷기", icon: "🚶" }, cycling: { label: "자전거", icon: "🚴" }, swimming: { label: "수영", icon: "🏊" }, yoga: { label: "요가", icon: "🧘" }, pilates: { label: "필라테스", icon: "🤸" }, "ball-sports": { label: "구기 운동", icon: "🏸" }, other: { label: "기타", icon: "📝" },
};

function recommendationFor(
  entries: DiaryEntry[],
  foods: FoodEntry[],
  today: string,
): FoodRecommendation {
  const reliableTags = calcFoodCorrelations(entries, foods)
    .filter((value) => value.count >= 3)
    .map((value) => ({
      tag: value.food,
      count: value.count,
      score: Math.max(0, 1 - Math.abs(value.avgBristolType - 4) / 3) * (1 - value.painRate),
    }))
    .filter((value) => value.score >= 0.72)
    .sort((left, right) => right.score - left.score || right.count - left.count);

  if (!reliableTags.length) {
    return {
      kind: "collecting",
      detail: `배변 ${FOOD_EFFECT_WINDOW.minHours}~${FOOD_EFFECT_WINDOW.maxHours}시간 전 식단 태그와 배변 기록이 3번 이상 쌓이면, 내 기록에 맞춘 메뉴를 추천해 드릴게요.`,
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
    detail: `의학적 진단이 아닌, 배변 ${FOOD_EFFECT_WINDOW.minHours}~${FOOD_EFFECT_WINDOW.maxHours}시간 전 식단을 바탕으로 한 개인 기록 경향이에요.`,
  };
}

export default function HomePage() {
  const router = useRouter();
  const { data: entries = [] } = useDiaryList();
  const { data: foods = [] } = useFoodEntries();
  const { data: workouts = [] } = useWorkouts();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
  const [calendarDate, setCalendarDate] = useState(today);
  // 홈은 정적 프리렌더 페이지라서, 빌드 시점에 만들어진 HTML에 "오늘" 표시
  // (kc-day-cell--today)가 빌드 날짜로 박힌다. 캘린더 라이브러리는 오늘을
  // 렌더링 시점의 new Date()로 계산하고, 하이드레이션은 어긋난 클래스 속성을
  // 고치지 않으므로 그 표시가 며칠씩 그대로 남는다. 달력은 브라우저에서
  // 마운트된 뒤에만 그려서 사용자 기기의 날짜로 오늘을 표시한다.
  const [isCalendarReady, setIsCalendarReady] = useState(false);

  useEffect(() => {
    setIsCalendarReady(true);
  }, []);
  const calendarEvents = useMemo<CalendarEvent[]>(() => {
    const foodGroups = new Map<string, { id: string; date: string; menus: string[] }>();
    foods.filter((food) => food.menu !== "기존 식단 태그").forEach((food) => {
      // mealGroupId 이전에 저장된 식단은 같은 먹은 시각을 하나의 식사로 본다.
      // event id는 실제 행 id를 유지해 수정 화면 진입도 안전하게 한다.
      const groupKey = food.mealGroupId ?? food.recordedAt;
      const current = foodGroups.get(groupKey) ?? { id: food.id, date: new Date(food.recordedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }), menus: [] };
      current.menus.push(food.menu);
      foodGroups.set(groupKey, current);
    });
    return [
      ...entries.map((entry) => ({ id: `bowel:${entry.id}`, calendarId: "bowel", title: `💩 ${entry.bristolType}형`, start: new Date(entry.recordedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }), end: new Date(entry.recordedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }), allDay: true })),
      ...workouts.map((workout) => { const meta = workoutLabel[workout.kind] ?? { label: "운동", icon: "💪" }; return { id: `workout:${workout.id}`, calendarId: "workout", title: `${meta.icon} ${meta.label}`, start: workout.workoutDate, end: workout.workoutDate, allDay: true }; }),
      ...[...foodGroups.values()].map((food) => ({ id: `food:${food.id}`, calendarId: "food", title: `🍽️ ${food.menus.join(", ")}`, start: food.date, end: food.date, allDay: true })),
    ];
  }, [entries, foods, workouts]);
  const recommendation = useMemo(
    () => recommendationFor(entries, foods, today),
    [entries, foods, today],
  );

  const openQuickRecord = (date: string) => window.dispatchEvent(new CustomEvent("poo-diary:open-quick-record", { detail: { date } }));
  const openCalendarEvent = (event: CalendarEvent) => {
    const [kind, id] = event.id.split(":", 2);
    if (kind === "bowel") router.push(`/diary/${id}/edit?from=home`);
    if (kind === "workout") router.push(`/day/${event.start.slice(0, 10)}?focus=workout&from=home`);
    if (kind === "food") router.push(`/food/${id}/edit?from=home`);
  };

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

      {/* 식단 추천 규칙을 고도화할 때까지 홈 노출을 잠시 중단한다.
      <section className={`mb-4 rounded-3xl border p-4 ${recommendation.kind === "ready" ? "border-teal-100 bg-teal-50/70" : "border-amber-100 bg-amber-50/60"}`}>
        <p className="text-xs font-bold tracking-widest text-teal-700">TODAY&apos;S FOOD IDEA</p>
        {recommendation.kind === "ready" ? <><h2 className="mt-1 text-lg font-black text-teal-950">오늘은 {recommendation.emoji} {recommendation.menu} 어때요?</h2><p className="mt-2 text-sm leading-relaxed text-teal-900">{recommendation.reason}</p><p className="mt-2 text-[11px] text-teal-700/70">{recommendation.detail}</p><Link href="/food" className="mt-3 inline-block text-xs font-bold text-teal-700 underline underline-offset-2">식단 기록하기 →</Link></> : <><h2 className="mt-1 text-base font-black text-amber-900">나만의 식단 추천을 준비하고 있어요</h2><p className="mt-2 text-sm leading-relaxed text-amber-800">{recommendation.detail}</p></>}
      </section>
      */}

      <section className="card poo-diary-calendar mb-6 overflow-hidden">
        {isCalendarReady ? (
          <KoreanCalendar
            view="month"
            currentDate={calendarDate}
            events={calendarEvents}
            calendars={HEALTH_CALENDARS}
            theme={HEALTH_CALENDAR_THEME}
            onNavigate={setCalendarDate}
            onEventClick={openCalendarEvent}
            onDropdownAction={({ action, date, event }) => {
              if (action === "create") openQuickRecord(date);
              if (action === "edit" && event) openCalendarEvent(event);
            }}
            renderDropdown={(payload, close) => <div className="p-2"><button type="button" onClick={() => { openQuickRecord(payload.date); close(); }} className="w-full rounded-lg px-3 py-2 text-left text-sm font-bold text-amber-800 hover:bg-amber-50">＋ 새로운 기록</button>{payload.events.map((event) => <button key={event.id} type="button" onClick={() => { openCalendarEvent(event); close(); }} className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-amber-50"><i className="h-2 w-2 rounded-full" style={{ backgroundColor: event.color ?? HEALTH_CALENDARS.find((calendar) => calendar.id === event.calendarId)?.color }} />{event.title}</button>)}</div>}
          />
        ) : (
          <div className="min-h-[520px]" aria-hidden="true" />
        )}
      </section>

    </main>
  );
}
