import type { DiaryEntry, FoodEntry, WorkoutSession } from "@poo-diary/shared";
import type { CalendarEvent } from "calendar-mercury-lab";

/**
 * 한국 시간 기준 날짜(YYYY-MM-DD)를 만드는 포매터.
 * `toLocaleDateString("en-CA", { timeZone })`를 기록마다 부르면 호출마다 Intl 포매터를
 * 새로 만들어 홈 첫 렌더가 수백 ms까지 느려진다. 포매터는 한 번만 만들어 재사용한다.
 */
const KST_DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** 배변 기록에서 옮겨온 태그 전용 행. 메뉴가 아니라 식사 시각도 기록 시각이다. */
const LEGACY_TAG_MENU = "기존 식단 태그";

export const WORKOUT_LABEL: Record<string, { label: string; icon: string }> = {
  strength: { label: "웨이트", icon: "🏋️" },
  climbing: { label: "클라이밍", icon: "🧗" },
  running: { label: "러닝", icon: "🏃" },
  cardio: { label: "유산소", icon: "🔥" },
  walking: { label: "걷기", icon: "🚶" },
  cycling: { label: "자전거", icon: "🚴" },
  swimming: { label: "수영", icon: "🏊" },
  yoga: { label: "요가", icon: "🧘" },
  pilates: { label: "필라테스", icon: "🤸" },
  "ball-sports": { label: "구기 운동", icon: "🏸" },
  volleyball: { label: "배구", icon: "🏐" },
  other: { label: "기타", icon: "📝" },
};

/**
 * 홈 달력에 올릴 배변·운동·식단 기록을 한 번에 만든다.
 *
 * 기록마다 Intl 포매터를 새로 만들던 계산을 포매터 재사용 + 시각별 날짜 캐시로 바꿔,
 * 400개 배변·2,000개 식단 기준 약 102ms에서 5ms로 줄였다(같은 데이터로 측정).
 */
export function buildHomeCalendarEvents(
  entries: DiaryEntry[],
  foods: FoodEntry[],
  workouts: WorkoutSession[],
): CalendarEvent[] {
  const dayKeys = new Map<string, string>();
  const dayKeyOf = (iso: string) => {
    const cached = dayKeys.get(iso);
    if (cached) return cached;
    const parsed = new Date(iso);
    const day = Number.isFinite(parsed.getTime()) ? KST_DAY_FORMATTER.format(parsed) : iso.slice(0, 10);
    dayKeys.set(iso, day);
    return day;
  };

  // mealGroupId 이전에 저장된 식단은 같은 먹은 시각을 하나의 식사로 본다.
  // event id는 실제 행 id를 유지해 수정 화면 진입도 안전하게 한다.
  const foodGroups = new Map<string, { id: string; day: string; menus: string[] }>();
  for (const food of foods) {
    if (food.menu === LEGACY_TAG_MENU) continue;
    const groupKey = food.mealGroupId ?? food.recordedAt;
    const group = foodGroups.get(groupKey);
    if (group) {
      group.menus.push(food.menu);
    } else {
      foodGroups.set(groupKey, { id: food.id, day: dayKeyOf(food.recordedAt), menus: [food.menu] });
    }
  }

  const events: CalendarEvent[] = [];
  for (const entry of entries) {
    const day = dayKeyOf(entry.recordedAt);
    events.push({
      id: `bowel:${entry.id}`,
      calendarId: "bowel",
      title: `💩 ${entry.bristolType}형`,
      start: day,
      end: day,
      allDay: true,
    });
  }
  for (const workout of workouts) {
    const meta = WORKOUT_LABEL[workout.kind] ?? { label: "운동", icon: "💪" };
    const gymName = workout.kind === "climbing" ? workout.gymName?.trim() : "";
    events.push({
      id: `workout:${workout.id}`,
      calendarId: "workout",
      title: gymName ? `${meta.icon} ${gymName}` : `${meta.icon} ${meta.label}`,
      start: workout.workoutDate,
      end: workout.workoutDate,
      allDay: true,
    });
  }
  for (const group of foodGroups.values()) {
    events.push({
      id: `food:${group.id}`,
      calendarId: "food",
      title: `🍽️ ${group.menus.join(", ")}`,
      start: group.day,
      end: group.day,
      allDay: true,
    });
  }
  return events;
}

/** 한국 시간 기준 오늘 날짜(YYYY-MM-DD). */
export function kstToday(now: Date = new Date()): string {
  return KST_DAY_FORMATTER.format(now);
}
