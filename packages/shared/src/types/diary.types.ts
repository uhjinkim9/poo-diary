/** 브리스톨 대변 형태 척도 (1~7) */
export type BristolType = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const BRISTOL_LABELS: Record<BristolType, string> = {
  1: "딱딱한 덩어리 (심한 변비)",
  2: "소시지형 (변비)",
  3: "표면 갈라진 소시지형 (정상)",
  4: "부드러운 소시지형 (이상적)",
  5: "부드러운 덩어리 (약한 설사)",
  6: "흐물흐물한 형태 (설사)",
  7: "물처럼 완전한 액체 (심한 설사)",
};

/** 대변 색상 */
export type StoolColor =
  | "brown"
  | "tan"
  | "dark-brown"
  | "yellow"
  | "green"
  | "red"
  | "black";

export const STOOL_COLOR_LABELS: Record<StoolColor, string> = {
  brown: "갈색 (정상)",
  tan: "황토색",
  "dark-brown": "진한 갈색",
  yellow: "노란색",
  green: "녹색",
  red: "붉은색",
  black: "검은색",
};

/** 식품 태그. 개인별 식단·배변 상관관계와 메뉴 추천의 근거로 사용한다. */
export const FOOD_TAGS = [
  "meat",
  "eggs",
  "fish",
  "dairy",
  "vegetables",
  "fruits",
  "rice",
  "bread",
  "noodles",
  "legumes",
  "nuts",
  "fermented",
  "fiber",
  "soup",
  "spicy",
  "fatty",
  "fried",
  "salty",
  "sugary",
  "dessert",
  "carbonated",
  "sugar-substitute",
  "caffeine",
  "alcohol",
  "processed",
  "water",
] as const;

export type FoodTag = (typeof FOOD_TAGS)[number];

export const FOOD_TAG_META: Record<FoodTag, {label: string; emoji: string}> = {
  meat: {label: "육류", emoji: "🥩"},
  eggs: {label: "달걀/난류", emoji: "🥚"},
  fish: {label: "생선/해산물", emoji: "🐟"},
  dairy: {label: "유제품", emoji: "🥛"},
  vegetables: {label: "채소", emoji: "🥗"},
  fruits: {label: "과일", emoji: "🍎"},
  rice: {label: "쌀/잡곡", emoji: "🍚"},
  bread: {label: "밀가루/빵", emoji: "🍞"},
  noodles: {label: "면류", emoji: "🍜"},
  legumes: {label: "콩/두부", emoji: "🫘"},
  nuts: {label: "견과류", emoji: "🥜"},
  fermented: {label: "발효식품", emoji: "🫙"},
  fiber: {label: "식이섬유", emoji: "🌾"},
  soup: {label: "국물/수분", emoji: "🍲"},
  spicy: {label: "매운 음식", emoji: "🌶️"},
  fatty: {label: "기름진 음식", emoji: "🍖"},
  fried: {label: "튀김", emoji: "🍤"},
  salty: {label: "짠 음식", emoji: "🧂"},
  sugary: {label: "단 음식", emoji: "🍰"},
  dessert: {label: "디저트", emoji: "🍮"},
  carbonated: {label: "탄산", emoji: "🥤"},
  "sugar-substitute": {label: "대체당", emoji: "🍬"},
  caffeine: {label: "카페인", emoji: "☕"},
  alcohol: {label: "알코올", emoji: "🍺"},
  processed: {label: "가공/패스트푸드", emoji: "🍟"},
  water: {label: "충분한 수분", emoji: "💧"},
};

/** 배변 일지 항목 */
export interface DiaryEntry {
  id: string;
  bristolType: BristolType;
  color: StoolColor;
  hasPain: boolean;
  painLevel?: number; // 1~5
  foods: FoodTag[];
  mealNote?: string;
  menstrualDay?: number | null; // 1~7 (7은 7일 이상)
  hadEnoughSleep: boolean;
  overate: boolean;
  hadUrgency: boolean;
  wasHardToHold: boolean;
  hadToStrain: boolean;
  feltIncomplete: boolean;
  feltRelieved: boolean;
  spentLongInToilet: boolean;
  memo?: string;
  recordedAt: string; // ISO 8601
  createdAt: string;
  updatedAt: string;
}

/** 배변 일지 생성 DTO */
export interface CreateDiaryDto {
  bristolType: BristolType;
  color: StoolColor;
  hasPain: boolean;
  painLevel?: number;
  foods?: FoodTag[];
  mealNote?: string;
  menstrualDay?: number | null;
  hadEnoughSleep?: boolean;
  overate?: boolean;
  hadUrgency?: boolean;
  wasHardToHold?: boolean;
  hadToStrain?: boolean;
  feltIncomplete?: boolean;
  feltRelieved?: boolean;
  spentLongInToilet?: boolean;
  memo?: string;
  recordedAt?: string;
}

/** 배변 일지 수정 DTO */
export interface UpdateDiaryDto extends Partial<CreateDiaryDto> {}

/** 날짜 단위 배변 상태. 실제 배변 기록과 분리해 저장한다. */
export interface DailyBowelStatus {
  date: string; // YYYY-MM-DD, Asia/Seoul 기준
  noBowelMovement: boolean;
}

/** 월경 시작일과 종료일. 날짜는 사용자의 로컬(한국) 날짜 기준이다. */
export interface MenstrualCycle {
  id: string;
  startedAt: string; // YYYY-MM-DD
  endedAt: string | null; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface CreateMenstrualCycleDto {
  startedAt: string;
}

export interface FinishMenstrualCycleDto {
  endedAt: string;
}

export interface UpdateMenstrualCycleDto {
  startedAt?: string;
  endedAt?: string | null;
}

export interface FoodEntry {
  id: string;
  mealGroupId: string | null;
  menu: string;
  tags: FoodTag[];
  recordedAt: string;
  createdAt: string;
  updatedAt: string;
}
export interface CreateFoodEntryDto {
  menu: string;
  tags?: FoodTag[];
  recordedAt?: string;
}
export interface UpdateFoodEntryDto extends Partial<CreateFoodEntryDto> {}
export interface FoodGroup {
  id: string;
  menus: string[];
  tags: FoodTag[];
  recordedAt: string;
}
export interface UpdateFoodGroupDto {
  menus: string[];
  tags?: FoodTag[];
  recordedAt?: string;
}

/** 식품별 배변 상관관계 통계 */
export interface FoodCorrelation {
  food: FoodTag;
  count: number; // 해당 식품을 먹은 기록 수(배변 기록과 연결된 횟수)
  avgBristolType: number; // 평균 브리스톨 유형
  painRate: number; // 통증 발생률 (0~1)
  /** 같은 기간 `foods`에서 해당 태그가 등장한 전체 횟수(배변과 연결될 수 있었던 식단 기록 수) */
  exposureCount?: number;
  /** 연결된 배변 중 이상 반응(통증 또는 묽은 변·단단한 변)이 있던 횟수 */
  adverseCount?: number;
  /** 연결된 배변 중 이상 반응 비율 (0~1) */
  adverseRate?: number;
  /** 표본 수와 섭취 대비 배변 연결 비율을 함께 반영한 정렬용 위험도 점수 */
  riskScore?: number;
}

/** 주간 통계 */
export interface WeeklyStats {
  week: string; // YYYY-WW
  totalCount: number;
  avgBristolType: number;
  mostFrequentColor: StoolColor;
  painCount: number;
}

export type WorkoutKind =
  | "strength"
  | "climbing"
  | "running"
  | "cardio"
  | "walking"
  | "cycling"
  | "swimming"
  | "yoga"
  | "pilates"
  | "ball-sports"
  | "volleyball"
  | "other";
/** 헬스장 유산소 기구 종류. 러닝은 따로 기록하므로 여기에 넣지 않는다. */
export type CardioMachine = "treadmill" | "cycle" | "elliptical" | "stepper";
/** 유산소 기구 한 번 기록. 숫자 항목은 비워 둘 수 있다. */
export interface CardioRecord {
  id?: string;
  machine: CardioMachine;
  durationMinutes?: number | null;
  durationSeconds?: number | null;
  calories?: number | null;
  /** 러닝머신 속도 (km/h) */
  speedKmh?: number | null;
  /** 러닝머신 경사 (%) */
  inclinePercent?: number | null;
  /** 러닝머신·사이클·일립티컬 거리 (km) */
  distanceKm?: number | null;
  /** 사이클·일립티컬·스텝밀 레벨(기어) */
  level?: number | null;
  /** 사이클 분당 회전수 (rpm) */
  cadenceRpm?: number | null;
  /** 스텝밀 계단 수 (개) */
  steps?: number | null;
}
export type BodyPart = "가슴" | "어깨" | "등" | "엉덩이" | "허벅지";
export interface StrengthSet {
  id?: string;
  exercise: string;
  setNumber: number;
  weightKg?: number | null;
  reps: number;
}
export interface ClimbingResult {
  id?: string;
  level: number;
  successCount: number;
}
export interface VolleyballRecord {
  durationMinutes?: number | null;
  score?: string | null;
  position?: string | null;
}

export interface RunningRecord {
  distanceKm?: number | null;
  pace?: string | null;
  cadence?: number | null;
}
export interface WorkoutSession {
  id: string;
  workoutDate: string;
  kind: WorkoutKind;
  bodyParts: BodyPart[];
  note?: string;
  /** 클라이밍 암장 이름 (선택) */
  gymName?: string | null;
  strengthSets: StrengthSet[];
  climbingResults: ClimbingResult[];
  running?: RunningRecord;
  volleyball?: VolleyballRecord;
  cardioRecords?: CardioRecord[];
  createdAt: string;
  updatedAt: string;
}
export interface SaveWorkoutDayDto {
  sessions: Array<{
    kind: WorkoutKind;
    bodyParts?: BodyPart[];
    note?: string;
    /** 클라이밍 암장 이름 (선택) */
    gymName?: string | null;
    strengthSets?: StrengthSet[];
    climbingResults?: ClimbingResult[];
    running?: RunningRecord;
    volleyball?: VolleyballRecord;
    cardioRecords?: CardioRecord[];
  }>;
}
export type RecordDateRange = {from?: string; to?: string};
