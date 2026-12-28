import {BadRequestException} from "@nestjs/common";
import {
  EXPORT_FORMAT_VERSION,
  FOOD_TAGS,
  type BodyPart,
  type BristolType,
  type FoodTag,
  type StoolColor,
  type WorkoutKind,
} from "@poo-diary/shared";

const FOOD_TAG_SET = new Set<string>(FOOD_TAGS);
const STOOL_COLORS = [
  "brown",
  "tan",
  "dark-brown",
  "yellow",
  "green",
  "red",
  "black",
] as const;
const STOOL_COLOR_SET = new Set<string>(STOOL_COLORS);
const BODY_PARTS = ["가슴", "어깨", "등", "엉덩이", "허벅지"] as const;
const BODY_PART_SET = new Set<string>(BODY_PARTS);
const WORKOUT_KINDS = [
  "strength",
  "climbing",
  "running",
  "cardio",
  "walking",
  "cycling",
  "swimming",
  "yoga",
  "pilates",
  "ball-sports",
  "volleyball",
  "other",
] as const;
const WORKOUT_KIND_SET = new Set<string>(WORKOUT_KINDS);
const CARDIO_MACHINES = ["treadmill", "cycle", "elliptical", "stepper"] as const;
const CARDIO_MACHINE_SET = new Set<string>(CARDIO_MACHINES);

const TOP_LEVEL_KEYS = new Set([
  "formatVersion",
  "exportedAt",
  "profile",
  "diaryEntries",
  "dailyBowelStatuses",
  "foodEntries",
  "workoutSessions",
  "inBodyRecords",
  "menstrualCycles",
]);

const DIARY_ENTRY_KEYS = new Set([
  "id",
  "bristolType",
  "color",
  "hasPain",
  "painLevel",
  "foods",
  "mealNote",
  "menstrualDay",
  "hadEnoughSleep",
  "overate",
  "hadUrgency",
  "wasHardToHold",
  "hadToStrain",
  "feltIncomplete",
  "feltRelieved",
  "spentLongInToilet",
  "memo",
  "recordedAt",
  "createdAt",
  "updatedAt",
]);

const DAILY_BOWEL_STATUS_KEYS = new Set([
  "id",
  "statusDate",
  "noBowelMovement",
  "createdAt",
  "updatedAt",
]);

const FOOD_ENTRY_KEYS = new Set([
  "id",
  "mealGroupId",
  "menu",
  "tags",
  "sourceDiaryEntryId",
  "recordedAt",
  "createdAt",
  "updatedAt",
]);

const WORKOUT_SESSION_KEYS = new Set([
  "id",
  "workoutDate",
  "kind",
  "bodyParts",
  "note",
  "gymName",
  "runningDistanceKm",
  "runningPace",
  "runningCadence",
  "volleyballDurationMinutes",
  "volleyballScore",
  "volleyballPosition",
  "createdAt",
  "updatedAt",
  "strengthSets",
  "climbingResults",
  "cardioRecords",
]);

const STRENGTH_SET_KEYS = new Set([
  "id",
  "exercise",
  "setNumber",
  "weightKg",
  "reps",
]);

const CLIMBING_RESULT_KEYS = new Set(["id", "level", "successCount"]);

const CARDIO_RECORD_KEYS = new Set([
  "id",
  "position",
  "machine",
  "durationMinutes",
  "durationSeconds",
  "calories",
  "speedKmh",
  "inclinePercent",
  "distanceKm",
  "level",
  "cadenceRpm",
  "steps",
]);

const INBODY_METRIC_KEYS = [
  "weightKg",
  "skeletalMuscleKg",
  "bodyFatKg",
  "bmi",
  "bodyFatPercent",
  "bmrKcal",
  "score",
  "waistHipRatio",
  "visceralFatLevel",
  "totalBodyWaterL",
  "proteinKg",
  "mineralKg",
] as const;

const INBODY_RECORD_KEYS = new Set([
  "id",
  "measuredAt",
  "device",
  ...INBODY_METRIC_KEYS,
]);

const MENSTRUAL_CYCLE_KEYS = new Set([
  "id",
  "startedAt",
  "endedAt",
  "createdAt",
  "updatedAt",
]);

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(Z|[+-](\d{2}):(\d{2}))$/;
const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DECIMAL_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INBODY_MAX_VALUE = 100000;

export interface ImportDiaryEntry {
  bristolType: BristolType;
  color: StoolColor;
  hasPain: boolean;
  painLevel: number | null;
  foods: FoodTag[];
  mealNote: string | null;
  menstrualDay: number | null;
  hadEnoughSleep: boolean;
  overate: boolean;
  hadUrgency: boolean;
  wasHardToHold: boolean;
  hadToStrain: boolean;
  feltIncomplete: boolean;
  feltRelieved: boolean;
  spentLongInToilet: boolean;
  memo: string | null;
  recordedAt: Date;
}

export interface ImportDailyBowelStatus {
  statusDate: string;
  noBowelMovement: boolean;
}

export interface ImportFoodEntry {
  mealGroupId: string | null;
  menu: string;
  tags: FoodTag[];
  recordedAt: Date;
}

export interface ImportStrengthSet {
  exercise: string;
  setNumber: number;
  weightKg: string | null;
  reps: number;
}

export interface ImportClimbingResult {
  level: number;
  successCount: number;
}

export interface ImportCardioRecord {
  position: number;
  machine: "treadmill" | "cycle" | "elliptical" | "stepper";
  durationMinutes: number | null;
  durationSeconds: number | null;
  calories: number | null;
  speedKmh: string | null;
  inclinePercent: string | null;
  distanceKm: string | null;
  level: number | null;
  cadenceRpm: number | null;
  steps: number | null;
}

export interface ImportWorkoutSession {
  workoutDate: string;
  kind: WorkoutKind;
  bodyParts: BodyPart[];
  note: string | null;
  gymName: string | null;
  runningDistanceKm: string | null;
  runningPace: string | null;
  runningCadence: number | null;
  volleyballDurationMinutes: number | null;
  volleyballScore: string | null;
  volleyballPosition: string | null;
  strengthSets: ImportStrengthSet[];
  climbingResults: ImportClimbingResult[];
  cardioRecords: ImportCardioRecord[];
}

export type ImportInBodyMetric = (typeof INBODY_METRIC_KEYS)[number];

export type ImportInBodyRecord = Record<ImportInBodyMetric, number | null> & {
  measuredAt: Date;
  device: string | null;
};

export interface ImportMenstrualCycle {
  startedAt: string;
  endedAt: string | null;
}

export interface ParsedExportImportPayload {
  formatVersion: number;
  diaryEntries: ImportDiaryEntry[];
  dailyBowelStatuses: ImportDailyBowelStatus[];
  foodEntries: ImportFoodEntry[];
  workoutSessions: ImportWorkoutSession[];
  inBodyRecords: ImportInBodyRecord[];
  menstrualCycles: ImportMenstrualCycle[];
}

type JsonObject = Record<string, unknown>;

function invalid(path: string, message: string): never {
  throw new BadRequestException(
    `가져오기 파일을 확인해 주세요. ${path}: ${message}`,
  );
}

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function objectAt(value: unknown, path: string): JsonObject {
  if (!isPlainObject(value)) invalid(path, "객체 형식이 아니에요.");
  return value;
}

function arrayAt(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) invalid(path, "목록(배열) 형식이 아니에요.");
  return value;
}

function rejectUnknownKeys(
  object: JsonObject,
  path: string,
  allowed: ReadonlySet<string>,
): void {
  for (const key of Object.keys(object)) {
    if (!allowed.has(key)) invalid(`${path}.${key}`, "알 수 없는 항목이에요.");
  }
}

function isCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isoDate(value: unknown, path: string): Date {
  if (typeof value !== "string") {
    invalid(path, "ISO 8601 시각 문자열이어야 해요.");
  }
  const match = ISO_TIMESTAMP_PATTERN.exec(value);
  if (!match) invalid(path, "ISO 8601 시각 형식이 아니에요.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (
    !isCalendarDate(year, month, day) ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    invalid(path, "존재하지 않는 날짜·시각이에요.");
  }
  if (match[7] !== "Z") {
    const offsetHour = Number(match[8]);
    const offsetMinute = Number(match[9]);
    if (offsetHour > 23 || offsetMinute > 59) {
      invalid(path, "시간대 오프셋이 올바르지 않아요.");
    }
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) invalid(path, "시각을 해석할 수 없어요.");
  return parsed;
}

function dateOnly(value: unknown, path: string): string {
  if (typeof value !== "string") {
    invalid(path, "YYYY-MM-DD 형식의 날짜 문자열이어야 해요.");
  }
  const match = DATE_ONLY_PATTERN.exec(value);
  if (
    !match ||
    !isCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))
  ) {
    invalid(path, "존재하지 않는 날짜예요. (YYYY-MM-DD)");
  }
  return value;
}

function bool(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") invalid(path, "true/false 값이어야 해요.");
  return value;
}

function optionalBool(
  value: unknown,
  path: string,
  fallback = false,
): boolean {
  return value === undefined ? fallback : bool(value, path);
}

function stringValue(
  value: unknown,
  path: string,
  maxLength: number,
  minLength = 0,
): string {
  if (typeof value !== "string") invalid(path, "문자열이어야 해요.");
  if (value.length < minLength) {
    invalid(
      path,
      minLength === 1
        ? "비어 있지 않은 문자열이어야 해요."
        : `${minLength}자 이상이어야 해요.`,
    );
  }
  if (value.length > maxLength) {
    invalid(path, `최대 ${maxLength}자까지 저장할 수 있어요.`);
  }
  return value;
}

function nullableString(
  value: unknown,
  path: string,
  maxLength: number,
): string | null {
  if (value === undefined || value === null) return null;
  return stringValue(value, path, maxLength);
}

function enumValue<T extends string>(
  value: unknown,
  path: string,
  allowed: ReadonlySet<string>,
  label: string,
): T {
  if (typeof value !== "string" || !allowed.has(value)) {
    invalid(path, `허용되지 않는 ${label} 값이에요.`);
  }
  return value as T;
}

function intValue(
  value: unknown,
  path: string,
  min: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    invalid(path, "정수여야 해요.");
  }
  if (value < min || value > max) {
    invalid(path, `${min}~${max} 사이의 정수여야 해요.`);
  }
  return value;
}

function nullableInt(
  value: unknown,
  path: string,
  min: number,
  max: number,
): number | null {
  if (value === undefined || value === null) return null;
  return intValue(value, path, min, max);
}

function nullableNumber(
  value: unknown,
  path: string,
  min: number,
  max: number,
): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    invalid(path, "숫자여야 해요.");
  }
  if (value < min || value > max) {
    invalid(path, `${min}~${max} 사이의 숫자여야 해요.`);
  }
  return value;
}

/** Postgres decimal 컬럼은 내보내기 JSON에서 문자열로 온다. 숫자로 들어온 값도 함께 받는다. */
function nullableDecimalString(
  value: unknown,
  path: string,
  min: number,
  max: number,
): string | null {
  if (value === undefined || value === null) return null;
  let text: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) invalid(path, "숫자여야 해요.");
    text = String(value);
  } else if (typeof value === "string") {
    text = value.trim();
  } else {
    invalid(path, "숫자 또는 숫자 문자열이어야 해요.");
  }
  if (!DECIMAL_PATTERN.test(text)) {
    invalid(path, "소수점 둘째 자리까지의 0 이상 숫자여야 해요.");
  }
  const numeric = Number(text);
  if (!Number.isFinite(numeric) || numeric < min || numeric > max) {
    invalid(path, `${min}~${max} 사이의 숫자여야 해요.`);
  }
  return text;
}

function nullableUuid(value: unknown, path: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    invalid(path, "UUID 형식이 아니에요.");
  }
  return value;
}

function foodTags(value: unknown, path: string): FoodTag[] {
  if (value === undefined) return [];
  const list = arrayAt(value, path);
  return list.map((item, index) => {
    if (typeof item !== "string" || !FOOD_TAG_SET.has(item)) {
      invalid(`${path}[${index}]`, "허용되지 않는 식품 태그예요.");
    }
    return item as FoodTag;
  });
}

function bodyParts(value: unknown, path: string): BodyPart[] {
  if (value === undefined) return [];
  const list = arrayAt(value, path);
  return list.map((item, index) => {
    if (typeof item !== "string" || !BODY_PART_SET.has(item)) {
      invalid(`${path}[${index}]`, "허용되지 않는 운동 부위예요.");
    }
    return item as BodyPart;
  });
}

/** 내보내기의 `id`, `createdAt`, `updatedAt`은 새 행에 복사하지 않지만 형식은 확인한다. */
function checkExportedMeta(object: JsonObject, path: string): void {
  if (object.id !== undefined && typeof object.id !== "string") {
    invalid(`${path}.id`, "문자열이어야 해요.");
  }
  if (object.createdAt !== undefined) {
    isoDate(object.createdAt, `${path}.createdAt`);
  }
  if (object.updatedAt !== undefined) {
    isoDate(object.updatedAt, `${path}.updatedAt`);
  }
}

function parseDiaryEntry(raw: unknown, path: string): ImportDiaryEntry {
  const object = objectAt(raw, path);
  rejectUnknownKeys(object, path, DIARY_ENTRY_KEYS);
  checkExportedMeta(object, path);
  return {
    bristolType: intValue(
      object.bristolType,
      `${path}.bristolType`,
      1,
      7,
    ) as BristolType,
    color: enumValue<StoolColor>(
      object.color,
      `${path}.color`,
      STOOL_COLOR_SET,
      "대변 색상",
    ),
    hasPain: bool(object.hasPain, `${path}.hasPain`),
    painLevel: nullableInt(object.painLevel, `${path}.painLevel`, 1, 5),
    foods: foodTags(object.foods, `${path}.foods`),
    mealNote: nullableString(object.mealNote, `${path}.mealNote`, 200),
    menstrualDay: nullableInt(object.menstrualDay, `${path}.menstrualDay`, 1, 7),
    hadEnoughSleep: optionalBool(
      object.hadEnoughSleep,
      `${path}.hadEnoughSleep`,
    ),
    overate: optionalBool(object.overate, `${path}.overate`),
    hadUrgency: optionalBool(object.hadUrgency, `${path}.hadUrgency`),
    wasHardToHold: optionalBool(object.wasHardToHold, `${path}.wasHardToHold`),
    hadToStrain: optionalBool(object.hadToStrain, `${path}.hadToStrain`),
    feltIncomplete: optionalBool(object.feltIncomplete, `${path}.feltIncomplete`),
    feltRelieved: optionalBool(object.feltRelieved, `${path}.feltRelieved`),
    spentLongInToilet: optionalBool(
      object.spentLongInToilet,
      `${path}.spentLongInToilet`,
    ),
    memo: nullableString(object.memo, `${path}.memo`, 300),
    recordedAt: isoDate(object.recordedAt, `${path}.recordedAt`),
  };
}

function parseDailyBowelStatus(
  raw: unknown,
  path: string,
): ImportDailyBowelStatus {
  const object = objectAt(raw, path);
  rejectUnknownKeys(object, path, DAILY_BOWEL_STATUS_KEYS);
  checkExportedMeta(object, path);
  return {
    statusDate: dateOnly(object.statusDate, `${path}.statusDate`),
    noBowelMovement: optionalBool(
      object.noBowelMovement,
      `${path}.noBowelMovement`,
    ),
  };
}

function parseFoodEntry(raw: unknown, path: string): ImportFoodEntry {
  const object = objectAt(raw, path);
  rejectUnknownKeys(object, path, FOOD_ENTRY_KEYS);
  checkExportedMeta(object, path);
  nullableUuid(object.sourceDiaryEntryId, `${path}.sourceDiaryEntryId`);
  return {
    mealGroupId: nullableUuid(object.mealGroupId, `${path}.mealGroupId`),
    menu: stringValue(object.menu, `${path}.menu`, 200, 1),
    tags: foodTags(object.tags, `${path}.tags`),
    recordedAt: isoDate(object.recordedAt, `${path}.recordedAt`),
  };
}

function parseStrengthSet(raw: unknown, path: string): ImportStrengthSet {
  const object = objectAt(raw, path);
  rejectUnknownKeys(object, path, STRENGTH_SET_KEYS);
  if (object.id !== undefined && typeof object.id !== "string") {
    invalid(`${path}.id`, "문자열이어야 해요.");
  }
  return {
    exercise: stringValue(object.exercise, `${path}.exercise`, 100, 1),
    setNumber: intValue(object.setNumber, `${path}.setNumber`, 1, 32767),
    weightKg: nullableDecimalString(
      object.weightKg,
      `${path}.weightKg`,
      0,
      99999.99,
    ),
    reps: intValue(object.reps, `${path}.reps`, 1, 999),
  };
}

function parseClimbingResult(raw: unknown, path: string): ImportClimbingResult {
  const object = objectAt(raw, path);
  rejectUnknownKeys(object, path, CLIMBING_RESULT_KEYS);
  if (object.id !== undefined && typeof object.id !== "string") {
    invalid(`${path}.id`, "문자열이어야 해요.");
  }
  return {
    level: intValue(object.level, `${path}.level`, 1, 10),
    successCount: intValue(object.successCount, `${path}.successCount`, 0, 999),
  };
}

function parseCardioRecord(raw: unknown, path: string): ImportCardioRecord {
  const object = objectAt(raw, path);
  rejectUnknownKeys(object, path, CARDIO_RECORD_KEYS);
  if (object.id !== undefined && typeof object.id !== "string") {
    invalid(`${path}.id`, "문자열이어야 해요.");
  }
  return {
    position:
      object.position === undefined
        ? 0
        : intValue(object.position, `${path}.position`, 0, 32767),
    machine: enumValue(
      object.machine,
      `${path}.machine`,
      CARDIO_MACHINE_SET,
      "유산소 기구",
    ),
    durationMinutes: nullableInt(
      object.durationMinutes,
      `${path}.durationMinutes`,
      0,
      999,
    ),
    durationSeconds: nullableInt(
      object.durationSeconds,
      `${path}.durationSeconds`,
      0,
      59,
    ),
    calories: nullableInt(object.calories, `${path}.calories`, 0, 9999),
    speedKmh: nullableDecimalString(
      object.speedKmh,
      `${path}.speedKmh`,
      0,
      99,
    ),
    inclinePercent: nullableDecimalString(
      object.inclinePercent,
      `${path}.inclinePercent`,
      0,
      99,
    ),
    distanceKm: nullableDecimalString(
      object.distanceKm,
      `${path}.distanceKm`,
      0,
      999,
    ),
    level: nullableInt(object.level, `${path}.level`, 0, 99),
    cadenceRpm: nullableInt(object.cadenceRpm, `${path}.cadenceRpm`, 0, 999),
    steps: nullableInt(object.steps, `${path}.steps`, 0, 99999),
  };
}

function parseWorkoutSession(raw: unknown, path: string): ImportWorkoutSession {
  const object = objectAt(raw, path);
  rejectUnknownKeys(object, path, WORKOUT_SESSION_KEYS);
  checkExportedMeta(object, path);
  const strengthSets =
    object.strengthSets === undefined
      ? []
      : arrayAt(object.strengthSets, `${path}.strengthSets`).map((item, index) =>
          parseStrengthSet(item, `${path}.strengthSets[${index}]`),
        );
  const climbingResults =
    object.climbingResults === undefined
      ? []
      : arrayAt(object.climbingResults, `${path}.climbingResults`).map(
          (item, index) =>
            parseClimbingResult(item, `${path}.climbingResults[${index}]`),
        );
  const cardioRecords =
    object.cardioRecords === undefined
      ? []
      : arrayAt(object.cardioRecords, `${path}.cardioRecords`).map(
          (item, index) =>
            parseCardioRecord(item, `${path}.cardioRecords[${index}]`),
        );
  return {
    workoutDate: dateOnly(object.workoutDate, `${path}.workoutDate`),
    kind: enumValue<WorkoutKind>(
      object.kind,
      `${path}.kind`,
      WORKOUT_KIND_SET,
      "운동 종류",
    ),
    bodyParts: bodyParts(object.bodyParts, `${path}.bodyParts`),
    note: nullableString(object.note, `${path}.note`, 500),
    gymName: nullableString(object.gymName, `${path}.gymName`, 100),
    runningDistanceKm: nullableDecimalString(
      object.runningDistanceKm,
      `${path}.runningDistanceKm`,
      0,
      99999.99,
    ),
    runningPace: nullableString(object.runningPace, `${path}.runningPace`, 20),
    runningCadence: nullableInt(
      object.runningCadence,
      `${path}.runningCadence`,
      0,
      999,
    ),
    volleyballDurationMinutes: nullableInt(
      object.volleyballDurationMinutes,
      `${path}.volleyballDurationMinutes`,
      1,
      1440,
    ),
    volleyballScore: nullableString(
      object.volleyballScore,
      `${path}.volleyballScore`,
      100,
    ),
    volleyballPosition: nullableString(
      object.volleyballPosition,
      `${path}.volleyballPosition`,
      50,
    ),
    strengthSets,
    climbingResults,
    cardioRecords,
  };
}

function parseInBodyRecord(raw: unknown, path: string): ImportInBodyRecord {
  const object = objectAt(raw, path);
  rejectUnknownKeys(object, path, INBODY_RECORD_KEYS);
  if (object.id !== undefined && typeof object.id !== "string") {
    invalid(`${path}.id`, "문자열이어야 해요.");
  }
  const metrics = {} as Record<ImportInBodyMetric, number | null>;
  for (const key of INBODY_METRIC_KEYS) {
    const max = key === "bodyFatPercent" ? 100 : INBODY_MAX_VALUE;
    metrics[key] = nullableNumber(object[key], `${path}.${key}`, 0, max);
  }
  return {
    measuredAt: isoDate(object.measuredAt, `${path}.measuredAt`),
    device: nullableString(object.device, `${path}.device`, 200),
    ...metrics,
  };
}

function parseMenstrualCycle(raw: unknown, path: string): ImportMenstrualCycle {
  const object = objectAt(raw, path);
  rejectUnknownKeys(object, path, MENSTRUAL_CYCLE_KEYS);
  checkExportedMeta(object, path);
  const startedAt = dateOnly(object.startedAt, `${path}.startedAt`);
  const endedAt =
    object.endedAt === undefined || object.endedAt === null
      ? null
      : dateOnly(object.endedAt, `${path}.endedAt`);
  if (endedAt !== null && endedAt < startedAt) {
    invalid(`${path}.endedAt`, "종료일은 시작일보다 빠를 수 없어요.");
  }
  return {startedAt, endedAt};
}

function parseCollection<T>(
  root: JsonObject,
  key: string,
  parser: (raw: unknown, path: string) => T,
): T[] {
  const list = arrayAt(root[key], key);
  return list.map((item, index) => parser(item, `${key}[${index}]`));
}

/**
 * `GET /export`가 만든 JSON 형식인지 strict하게 확인하고, DB에 넣을 수 있는
 * 값으로 정리한다. 형식이 어긋나면 400 BadRequestException을 던진다.
 */
export function parseExportImportPayload(
  input: unknown,
): ParsedExportImportPayload {
  const root = objectAt(input, "파일 최상위");
  rejectUnknownKeys(root, "파일 최상위", TOP_LEVEL_KEYS);
  if (root.formatVersion === undefined) {
    invalid("formatVersion", "항목이 없어요.");
  }
  if (typeof root.formatVersion !== "number") {
    invalid("formatVersion", "숫자여야 해요.");
  }
  if (root.formatVersion !== EXPORT_FORMAT_VERSION) {
    invalid(
      "formatVersion",
      `지원하지 않는 버전이에요. (지원 버전: ${EXPORT_FORMAT_VERSION})`,
    );
  }
  if (root.exportedAt !== undefined) {
    isoDate(root.exportedAt, "exportedAt");
  }
  if (root.profile !== undefined) {
    objectAt(root.profile, "profile");
  }
  for (const key of [
    "diaryEntries",
    "dailyBowelStatuses",
    "foodEntries",
    "workoutSessions",
    "inBodyRecords",
  ]) {
    if (root[key] === undefined) invalid(key, "목록이 없어요.");
  }
  return {
    formatVersion: EXPORT_FORMAT_VERSION,
    diaryEntries: parseCollection(root, "diaryEntries", parseDiaryEntry),
    dailyBowelStatuses: parseCollection(
      root,
      "dailyBowelStatuses",
      parseDailyBowelStatus,
    ),
    foodEntries: parseCollection(root, "foodEntries", parseFoodEntry),
    workoutSessions: parseCollection(
      root,
      "workoutSessions",
      parseWorkoutSession,
    ),
    inBodyRecords: parseCollection(root, "inBodyRecords", parseInBodyRecord),
    menstrualCycles:
      root.menstrualCycles === undefined
        ? []
        : parseCollection(root, "menstrualCycles", parseMenstrualCycle),
  };
}
