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

export interface DailyAdvice extends DailyAdviceContent {
  id: string;
  adviceDate: string;
  createdAt: string;
}

export interface TodayAdviceResponse {
  available: boolean;
  advice: DailyAdvice | null;
}
