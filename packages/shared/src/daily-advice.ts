export interface DailyAdviceContent {
  summary: string;
  nutritionAndMeals: {
    macroDirection: string;
    energyDirection: string;
    portionGuide: string;
    menuExamples: string[];
  };
  workoutAndRest: {
    weeklyFrequency: string;
    todayIntensity: string;
    restTiming: string;
  };
  gutAndCycleNote: {
    gutNote: string;
    cycleNote: string | null;
  };
}

export interface DailyAdviceRecordBasis {
  bowelEntries: number;
  noBowelDays: number;
  meals: number;
  taggedMeals: number;
  workouts: number;
  inBodyDate: string | null;
}

export interface DailyAdvice extends DailyAdviceContent {
  id: string;
  adviceDate: string;
  createdAt: string;
  recordBasis?: DailyAdviceRecordBasis | null;
  /** 팁을 만든 뒤 오늘 기록이 새로 추가·수정되었는지 여부. */
  stale?: boolean;
}

export interface TodayAdviceResponse {
  available: boolean;
  advice: DailyAdvice | null;
}

export function getDailyAdvicePeriod(now = new Date()) {
  const hourMs = 3_600_000;
  const dayMs = 24 * hourMs;
  // KST is UTC+9. Moving the day boundary to 08:00 KST adds one hour to UTC.
  const periodIndex = Math.floor((now.getTime() + hourMs) / dayMs);
  return {
    adviceDate: new Date(periodIndex * dayMs).toISOString().slice(0, 10),
    resetsAt: (periodIndex + 1) * dayMs - hourMs,
  };
}
export interface AdviceQuestionItem {
  id: string;
  question: string;
  answer: string;
  createdAt: string;
}

export interface AdviceQuestionsTodayResponse {
  questionDate: string;
  dailyLimit: number;
  used: number;
  remaining: number;
  canReset: boolean;
  items: AdviceQuestionItem[];
}

export interface AskAdviceQuestionRequest {
  question: string;
}

export interface AskAdviceQuestionResponse {
  item: AdviceQuestionItem;
  dailyLimit: number;
  used: number;
  remaining: number;
}
