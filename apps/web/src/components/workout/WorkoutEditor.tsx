"use client";

import {useMemo, useState} from "react";
import {
  CARDIO_MACHINE_LABELS,
  distanceFromSpeed,
  matchSuggestions,
  normalizeDecimalInput,
  normalizeIntegerInput,
  paceFromSpeed,
  paceFromTimeAndDistance,
  type BodyPart,
  type CardioMachine,
  type CardioRecord,
  type SaveWorkoutDayDto,
  type StrengthSet,
  type WorkoutSession,
  type WorkoutKind,
} from "@poo-diary/shared";
import {useSuggestionHides} from "@/hooks/useSuggestions";
import {SuggestionList, SuggestionUndo} from "@/components/ui/SuggestionList";
import {Toast} from "@/components/ui/Toast";

const PARTS: BodyPart[] = ["가슴", "어깨", "등", "엉덩이", "허벅지"];
const VOLLEYBALL_POSITIONS = [
  "세터",
  "아웃사이드 히터",
  "아포짓 스파이커",
  "미들 블로커",
  "리베로",
];
const WORKOUT_OPTIONS: Array<{kind: WorkoutKind; label: string}> = [
  {kind: "strength", label: "🏋️ 웨이트"},
  {kind: "climbing", label: "🧗 클라이밍"},
  {kind: "running", label: "🏃 러닝"},
  {kind: "cardio", label: "🔥 유산소"},
  {kind: "walking", label: "🚶 걷기"},
  {kind: "cycling", label: "🚴 자전거"},
  {kind: "swimming", label: "🏊 수영"},
  {kind: "yoga", label: "🧘 요가"},
  {kind: "pilates", label: "🤸 필라테스"},
  {kind: "ball-sports", label: "🏸 구기 운동"},
  {kind: "volleyball", label: "🏐 배구"},
  {kind: "other", label: "📝 기타"},
];
const CARDIO_MACHINES: CardioMachine[] = [
  "treadmill",
  "cycle",
  "elliptical",
  "stepper",
];
type CardioDraft = {
  machine: CardioMachine;
  durationMinutes: number | null;
  durationSeconds: number | null;
  calories: number | null;
  speedKmh: number | null;
  inclinePercent: number | null;
  distanceKm: number | null;
  /** 거리 칸을 비워 두면 러닝머신 속도×시간으로 자동 계산해 채운다. */
  distanceAuto: boolean;
  level: number | null;
  cadenceRpm: number | null;
  steps: number | null;
};
const blankCardio = (record?: CardioRecord): CardioDraft => ({
  machine: record?.machine ?? "treadmill",
  durationMinutes: record?.durationMinutes ?? null,
  durationSeconds: record?.durationSeconds ?? null,
  calories: record?.calories ?? null,
  speedKmh: record?.speedKmh ?? null,
  inclinePercent: record?.inclinePercent ?? null,
  distanceKm: record?.distanceKm ?? null,
  // 저장된 거리가 없으면 속도×시간으로 채우고, 사용자가 직접 고치면 그 값을 쓴다.
  distanceAuto: record ? record.distanceKm == null : true,
  level: record?.level ?? null,
  cadenceRpm: record?.cadenceRpm ?? null,
  steps: record?.steps ?? null,
});
const nullIfEmpty = (value: string) => (value === "" ? null : Number(value));
const fillAutoDistance = (draft: CardioDraft): CardioDraft =>
  draft.machine === "treadmill" && draft.distanceAuto
    ? {
        ...draft,
        distanceKm: distanceFromSpeed(
          draft.speedKmh,
          draft.durationMinutes,
          draft.durationSeconds,
        ),
      }
    : draft;
const hasCardioValue = (draft: CardioDraft) =>
  [
    draft.durationMinutes,
    draft.durationSeconds,
    draft.calories,
    draft.speedKmh,
    draft.inclinePercent,
    draft.machine === "stepper" ? null : draft.distanceKm,
    draft.level,
    draft.machine === "cycle" ? draft.cadenceRpm : null,
    draft.machine === "stepper" ? draft.steps : null,
  ].some((value) => value !== null);
const toCardioRecord = (draft: CardioDraft): CardioRecord => {
  const base = {
    machine: draft.machine,
    durationMinutes: draft.durationMinutes,
    durationSeconds: draft.durationSeconds,
    calories: draft.calories,
  };
  if (draft.machine === "treadmill")
    return {
      ...base,
      speedKmh: draft.speedKmh,
      inclinePercent: draft.inclinePercent,
      distanceKm: draft.distanceKm,
    };
  if (draft.machine === "cycle")
    return {
      ...base,
      level: draft.level,
      distanceKm: draft.distanceKm,
      cadenceRpm: draft.cadenceRpm,
    };
  if (draft.machine === "elliptical")
    return {...base, level: draft.level, distanceKm: draft.distanceKm};
  return {...base, level: draft.level, steps: draft.steps};
};
const GENERIC_KINDS: WorkoutKind[] = [
  "walking",
  "cycling",
  "swimming",
  "yoga",
  "pilates",
  "ball-sports",
  "other",
];
// 처음 웨이트를 기록하는 사람도 대표 동작을 바로 찾을 수 있게 기본으로 제공해요.
const DEFAULT_STRENGTH_EXERCISES = [
  "스쿼트",
  "컨벤셔널 데드리프트",
  "벤치 프레스",
  "오버헤드 숄더 프레스",
];
type ExerciseSetDraft = {
  weightKg: string;
  reps: string;
};
type ExerciseDraft = {
  exercise: string;
  sets: ExerciseSetDraft[];
};
const MAX_REPS = 999;
const isValidReps = (value: string) => {
  if (!/^\d+$/.test(value)) return false;
  const reps = Number(value);
  return reps >= 1 && reps <= MAX_REPS;
};
// 새 세트는 빈칸으로 시작한다. 횟수 칸은 placeholder "0"으로 보여 주고,
// 저장 전에 1회 이상 입력했는지 검사한다.
const blankSet = (previous?: ExerciseSetDraft): ExerciseSetDraft => ({
  weightKg: previous?.weightKg ?? "",
  reps: "",
});
const toSetDraft = (
  set: Pick<StrengthSet, "weightKg" | "reps">,
): ExerciseSetDraft => ({
  weightKg: set.weightKg == null ? "" : String(set.weightKg),
  reps: set.reps > 0 ? String(set.reps) : "",
});
const toExercises = (sets: StrengthSet[]): ExerciseDraft[] => {
  const grouped = new Map<string, ExerciseDraft>();
  sets.forEach((set) => {
    const group = grouped.get(set.exercise) ?? {
      exercise: set.exercise,
      sets: [],
    };
    group.sets.push(toSetDraft(set));
    grouped.set(set.exercise, group);
  });
  return grouped.size
    ? [...grouped.values()]
    : [{exercise: "", sets: [blankSet()]}];
};

function CardioNumberField({
  label,
  value,
  onChange,
  step,
  max,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  step?: string;
  max?: number;
}) {
  return (
    <label className="text-xs text-gray-600">
      {label}
      <input
        type="number"
        min="0"
        max={max ?? 999}
        step={step ?? "1"}
        inputMode={step ? "decimal" : "numeric"}
        value={value ?? ""}
        placeholder="선택"
        onChange={(event) => onChange(nullIfEmpty(event.target.value))}
        className="mt-1 w-full min-w-0 rounded-lg border border-rose-100 bg-white p-2 text-sm"
      />
    </label>
  );
}

export function WorkoutEditor({
  date,
  initial,
  exerciseSuggestions,
  gymSuggestions,
  onSave,
  onDelete,
  saving,
  deleting,
}: {
  date: string;
  initial: WorkoutSession[];
  exerciseSuggestions: string[];
  gymSuggestions: string[];
  onSave: (dto: SaveWorkoutDayDto) => void;
  onDelete?: () => void;
  saving: boolean;
  deleting?: boolean;
}) {
  const strength = initial.find((item) => item.kind === "strength");
  const climbing = initial.find((item) => item.kind === "climbing");
  const running = initial.find((item) => item.kind === "running");
  const volleyball = initial.find((item) => item.kind === "volleyball")?.volleyball;
  const [volleyballMinutes, setVolleyballMinutes] = useState(
    volleyball?.durationMinutes?.toString() ?? "",
  );
  const [volleyballScore, setVolleyballScore] = useState(volleyball?.score ?? "");
  const [volleyballPosition, setVolleyballPosition] = useState(volleyball?.position ?? "");
  const volleyballPositions = volleyballPosition.trim()
    ? matchSuggestions(VOLLEYBALL_POSITIONS, volleyballPosition, new Set())
    : VOLLEYBALL_POSITIONS;
  const cardio = initial.find((item) => item.kind === "cardio");
  const [selectedKinds, setSelectedKinds] = useState<WorkoutKind[]>(
    initial.map((item) => item.kind),
  );
  const [parts, setParts] = useState<BodyPart[]>(strength?.bodyParts ?? []);
  const [exercises, setExercises] = useState<ExerciseDraft[]>(
    toExercises(strength?.strengthSets ?? []),
  );
  const [levels, setLevels] = useState<number[]>(
    Array.from(
      {length: 10},
      (_, i) =>
        climbing?.climbingResults.find((r) => r.level === i + 1)
          ?.successCount ?? 0,
    ),
  );
  const [gymName, setGymName] = useState(climbing?.gymName ?? "");
  const [genericNotes, setGenericNotes] = useState<
    Partial<Record<WorkoutKind, string>>
  >(() =>
    Object.fromEntries(
      initial
        .filter((item) => GENERIC_KINDS.includes(item.kind))
        .map((item) => [item.kind, item.note ?? ""]),
    ),
  );
  const [runningDistanceKm, setRunningDistanceKm] = useState<number | null>(
    running?.running?.distanceKm ?? null,
  );
  const [runningPace, setRunningPace] = useState(running?.running?.pace ?? "");
  const [runningCadence, setRunningCadence] = useState<number | null>(
    running?.running?.cadence ?? null,
  );
  const [cardioDrafts, setCardioDrafts] = useState<CardioDraft[]>(() =>
    cardio?.cardioRecords?.length
      ? cardio.cardioRecords.map((record) =>
          fillAutoDistance(blankCardio(record)),
        )
      : [blankCardio()],
  );
  const [note, setNote] = useState(strength?.note ?? "");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [focusedExerciseIndex, setFocusedExerciseIndex] = useState<
    number | null
  >(null);
  const [focusedGym, setFocusedGym] = useState(false);
  // 자동완성에서 숨긴 동작·암장은 여기서 걸러 낸다. 저장된 운동 기록은 그대로 남는다.
  const {hiddenKeys, hide, restore, lastHidden} =
    useSuggestionHides("exercise");
  const {
    hiddenKeys: hiddenGymKeys,
    hide: hideGym,
    restore: restoreGym,
    lastHidden: lastHiddenGym,
  } = useSuggestionHides("gym");
  const hasKind = (kind: WorkoutKind) => selectedKinds.includes(kind);
  const toggleKind = (kind: WorkoutKind) =>
    setSelectedKinds((current) =>
      current.includes(kind)
        ? current.filter((item) => item !== kind)
        : [...current, kind],
    );
  const updateCardio = (index: number, patch: Partial<CardioDraft>) =>
    setCardioDrafts((current) =>
      current.map((draft, i) =>
        i === index ? fillAutoDistance({...draft, ...patch}) : draft,
      ),
    );
  const changeCardioMachine = (index: number, machine: CardioMachine) =>
    setCardioDrafts((current) =>
      current.map((draft, i) =>
        i === index
          ? fillAutoDistance({
              ...blankCardio(),
              machine,
              durationMinutes: draft.durationMinutes,
              durationSeconds: draft.durationSeconds,
              calories: draft.calories,
            })
          : draft,
      ),
    );
  const updateExercise = (
    exerciseIndex: number,
    patch: Partial<ExerciseDraft>,
  ) =>
    setExercises((current) =>
      current.map((exercise, index) =>
        index === exerciseIndex ? {...exercise, ...patch} : exercise,
      ),
    );
  const updateSet = (
    exerciseIndex: number,
    setIndex: number,
    patch: Partial<ExerciseDraft["sets"][number]>,
  ) =>
    setExercises((current) =>
      current.map((exercise, index) =>
        index === exerciseIndex
          ? {
              ...exercise,
              sets: exercise.sets.map((set, i) =>
                i === setIndex ? {...set, ...patch} : set,
              ),
            }
          : exercise,
      ),
    );
  const addSet = (exerciseIndex: number) =>
    setExercises((current) =>
      current.map((exercise, index) =>
        index === exerciseIndex
          ? {
              ...exercise,
              sets: [...exercise.sets, blankSet(exercise.sets.at(-1))],
            }
          : exercise,
      ),
    );
  const removeSet = (exerciseIndex: number, setIndex: number) =>
    setExercises((current) =>
      current.map((exercise, index) =>
        index !== exerciseIndex
          ? exercise
          : exercise.sets.length === 1
            ? {...exercise, sets: [blankSet()]}
            : {
                ...exercise,
                sets: exercise.sets.filter((_, i) => i !== setIndex),
              },
      ),
    );
  const removeExercise = (exerciseIndex: number) =>
    setExercises((current) =>
      current.length === 1
        ? [{exercise: "", sets: [blankSet()]}]
        : current.filter((_, index) => index !== exerciseIndex),
    );
  const matchingExercises = useMemo(
    () =>
      exercises.map((exercise) =>
        matchSuggestions(
          exerciseSuggestions.concat(DEFAULT_STRENGTH_EXERCISES),
          exercise.exercise,
          hiddenKeys,
        ),
      ),
    [exerciseSuggestions, exercises, hiddenKeys],
  );
  // 암장 이름은 이전 클라이밍 기록에서 모은 후보로 동작 이름과 같은 규칙으로 추천한다.
  const matchingGyms = useMemo(
    () => matchSuggestions(gymSuggestions, gymName, hiddenGymKeys),
    [gymSuggestions, gymName, hiddenGymKeys],
  );
  const save = () => {
    setValidationAttempted(true);
    const hasInvalidReps = exercises.some(
      (exercise) =>
        exercise.exercise.trim() &&
        exercise.sets.some((set) => !isValidReps(set.reps)),
    );
    if (hasInvalidReps) {
      setToastMessage("운동 세트 횟수는 1회 이상 입력해 주세요.");
      return;
    }
    if (
      hasKind("volleyball") &&
      volleyballMinutes !== "" &&
      (!/^\d+$/.test(volleyballMinutes) ||
        Number(volleyballMinutes) < 1 ||
        Number(volleyballMinutes) > 1440)
    ) {
      setToastMessage("배구 시간은 1~1440분 사이의 정수로 입력해 주세요.");
      return;
    }
    setToastMessage(null);
    const sessions: SaveWorkoutDayDto["sessions"] = [];
    const strengthSets = exercises.flatMap((exercise) =>
      exercise.exercise.trim()
        ? exercise.sets.map((set, index) => ({
            exercise: exercise.exercise.trim(),
            setNumber: index + 1,
            weightKg: set.weightKg === "" ? 0 : Number(set.weightKg),
            reps: set.reps === "" ? 0 : Number(set.reps),
          }))
        : [],
    );
    // 동작·세트가 비어 있어도 "웨이트를 했다"는 날짜 기록은 남긴다.
    if (hasKind("strength"))
      sessions.push({kind: "strength", bodyParts: parts, note, strengthSets});
    if (hasKind("climbing"))
      sessions.push({
        kind: "climbing",
        gymName: gymName.trim() || undefined,
        climbingResults: levels.map((successCount, index) => ({
          level: index + 1,
          successCount,
        })),
      });
    if (hasKind("running"))
      sessions.push({
        kind: "running",
        running: {
          distanceKm: runningDistanceKm,
          pace: runningPace || null,
          cadence: runningCadence,
        },
      });
    if (hasKind("volleyball"))
      sessions.push({
        kind: "volleyball",
        volleyball: {
          durationMinutes: volleyballMinutes === "" ? null : Number(volleyballMinutes),
          score: volleyballScore.trim() || null,
          position: volleyballPosition.trim() || null,
        },
      });
    if (hasKind("cardio")) {
      // 여러 기구 중 숫자를 하나도 채우지 않은 빈 줄은 저장하지 않는다.
      const filled = cardioDrafts
        .map(fillAutoDistance)
        .filter(hasCardioValue)
        .map(toCardioRecord);
      sessions.push({kind: "cardio", cardioRecords: filled});
    }
    GENERIC_KINDS.filter(hasKind).forEach((kind) =>
      sessions.push({kind, note: genericNotes[kind]?.trim() || undefined}),
    );
    onSave({sessions});
  };

  return (
    <section className="card p-5">
      <p className="text-xs font-bold tracking-widest text-amber-500">
        운동 기록 · {date}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {WORKOUT_OPTIONS.map(({kind, label}) => (
          <button
            key={kind}
            type="button"
            onClick={() => toggleKind(kind)}
            className={`rounded-xl px-1.5 py-2.5 text-[11px] font-bold ${hasKind(kind) ? "bg-amber-800 text-white" : "bg-amber-50 text-amber-800"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!selectedKinds.length && (
        <p className="mt-3 text-center text-xs text-gray-500">
          오늘 한 운동을 골라주세요. 여러 개 선택할 수 있어요.
        </p>
      )}
      {hasKind("strength") && (
        <div className="mt-5 border-t border-amber-100 pt-5">
          <p className="text-xs font-bold text-amber-800">
            🏋️ 웨이트 · 운동 부위
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PARTS.map((part) => (
              <button
                type="button"
                key={part}
                onClick={() =>
                  setParts((value) =>
                    value.includes(part)
                      ? value.filter((item) => item !== part)
                      : [...value, part],
                  )
                }
                className={`rounded-full px-3 py-2 text-xs font-bold ${parts.includes(part) ? "bg-amber-800 text-white" : "bg-amber-50 text-amber-700"}`}
              >
                {part}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="웨이트 메모 (선택)"
            className="mt-3 w-full rounded-xl border border-amber-100 p-2 text-xs"
          />
          <div className="mt-4 space-y-3">
            {exercises.map((exercise, exerciseIndex) => (
              <div
                key={exerciseIndex}
                className="rounded-xl bg-amber-50 p-3"
              >
                <div className="relative">
                  <input
                    value={exercise.exercise}
                    onFocus={() => setFocusedExerciseIndex(exerciseIndex)}
                    onBlur={() =>
                      setTimeout(() => setFocusedExerciseIndex(null), 150)
                    }
                    onChange={(event) =>
                      updateExercise(exerciseIndex, {
                        exercise: event.target.value,
                      })
                    }
                    placeholder="동작 예: 스쿼트"
                    className="w-full rounded-lg border p-2 text-sm font-bold"
                  />
                  {focusedExerciseIndex === exerciseIndex &&
                    matchingExercises[exerciseIndex].length > 0 && (
                      <SuggestionList
                        items={matchingExercises[exerciseIndex]}
                        onSelect={(name) => {
                          updateExercise(exerciseIndex, {exercise: name});
                          setFocusedExerciseIndex(null);
                        }}
                        onHide={hide}
                        className="rounded-lg"
                        itemClassName="text-amber-900"
                      />
                    )}
                </div>
                {exercise.sets.map((set, setIndex) => (
                  <div
                    key={setIndex}
                    className="mt-2 flex items-center gap-2 text-xs"
                  >
                    <span className="w-11 shrink-0 whitespace-nowrap font-bold">
                      {setIndex + 1} SET
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label={`${setIndex + 1}세트 무게(kg)`}
                      value={set.weightKg}
                      onBlur={() => {
                        if (set.weightKg === "")
                          updateSet(exerciseIndex, setIndex, {
                            weightKg: "0",
                          });
                      }}
                      onChange={(event) =>
                        updateSet(exerciseIndex, setIndex, {
                          weightKg: normalizeDecimalInput(event.target.value),
                        })
                      }
                      placeholder="kg"
                      className="w-14 min-w-0 rounded-lg border p-2"
                    />
                    <span className="shrink-0">kg</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      aria-label={`${setIndex + 1}세트 횟수`}
                      aria-invalid={
                        validationAttempted && !isValidReps(set.reps)
                      }
                      value={set.reps}
                      placeholder="0"
                      onChange={(event) =>
                        updateSet(exerciseIndex, setIndex, {
                          reps: normalizeIntegerInput(event.target.value),
                        })
                      }
                      className={`w-12 min-w-0 rounded-lg border p-2 ${
                        validationAttempted && !isValidReps(set.reps)
                          ? "border-rose-400 bg-rose-50"
                          : ""
                      }`}
                    />
                    <span className="shrink-0">회</span>
                    <button
                      type="button"
                      aria-label={`${setIndex + 1}세트 삭제`}
                      title="세트 삭제"
                      onClick={() => removeSet(exerciseIndex, setIndex)}
                      className="ml-auto shrink-0 px-1 text-lg font-bold leading-none text-rose-500"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => addSet(exerciseIndex)}
                    className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-bold text-amber-800"
                  >
                    + 세트 추가
                  </button>
                  <button
                    type="button"
                    aria-label="동작 삭제"
                    title="동작 삭제"
                    onClick={() => removeExercise(exerciseIndex)}
                    className="px-1 text-xl font-bold leading-none text-rose-500"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
          <SuggestionUndo
            label={lastHidden}
            onRestore={() => lastHidden && restore(lastHidden)}
          />
          <button
            type="button"
            onClick={() =>
              setExercises((current) => [
                ...current,
                {exercise: "", sets: [blankSet()]},
              ])
            }
            className="mt-2 w-full rounded-xl border border-amber-200 py-2 text-xs font-bold text-amber-800"
          >
            + 동작 추가
          </button>
        </div>
      )}
      {hasKind("climbing") && (
        <div className="mt-5 border-t border-amber-100 pt-5">
          <p className="text-xs font-bold text-sky-800">
            🧗 클라이밍 · 성공 횟수
          </p>
          <div className="mt-3">
            <label
              htmlFor="climbing-gym-name"
              className="block text-xs text-sky-900"
            >
              암장 이름{" "}
              <span className="font-normal text-gray-400">(선택)</span>
            </label>
            <div className="relative mt-1">
              <input
                id="climbing-gym-name"
                type="text"
                autoComplete="off"
                maxLength={100}
                value={gymName}
                onFocus={() => setFocusedGym(true)}
                onBlur={() => setTimeout(() => setFocusedGym(false), 150)}
                onChange={(event) => setGymName(event.target.value)}
                placeholder="예: 서울숲클라이밍 구로점, 더클라임 신림점"
                className="w-full min-w-0 rounded-lg border border-sky-100 bg-white p-2 text-sm"
              />
              {focusedGym && matchingGyms.length > 0 && (
                <SuggestionList
                  items={matchingGyms}
                  onSelect={(name) => {
                    setGymName(name);
                    setFocusedGym(false);
                  }}
                  onHide={hideGym}
                  className="rounded-lg"
                  itemClassName="text-sky-900"
                />
              )}
            </div>
            <SuggestionUndo
              label={lastHiddenGym}
              onRestore={() => lastHiddenGym && restoreGym(lastHiddenGym)}
            />
          </div>
          <div className="mt-2 grid grid-cols-5 gap-2">
            {levels.map((count, index) => (
              <label
                key={index}
                className="rounded-xl bg-sky-50 p-2 text-center text-xs text-sky-900"
              >
                L{index + 1}
                <input
                  type="number"
                  min="0"
                  value={count || ""}
                  placeholder="0"
                  onChange={(event) =>
                    setLevels((value) =>
                      value.map((item, i) =>
                        i === index ? Number(event.target.value || 0) : item,
                      ),
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-sky-100 bg-white p-1 text-center"
                />
              </label>
            ))}
          </div>
        </div>
      )}
      {hasKind("volleyball") && (
        <div className="mt-5 border-t border-amber-100 pt-5">
          <p className="text-xs font-bold text-amber-800">🏐 배구</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block text-xs text-amber-900">
              운동 시간 (분)
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={1440}
                step={1}
                value={volleyballMinutes}
                onChange={(event) => setVolleyballMinutes(event.target.value)}
                placeholder="예: 60"
                className="mt-1 w-full min-w-0 rounded-lg border border-amber-100 bg-white p-2 text-sm"
              />
            </label>
            <label className="block text-xs text-amber-900">
              스코어
              <input
                type="text"
                maxLength={100}
                value={volleyballScore}
                onChange={(event) => setVolleyballScore(event.target.value)}
                placeholder="예: 2:1 또는 25:20"
                className="mt-1 w-full min-w-0 rounded-lg border border-amber-100 bg-white p-2 text-sm"
              />
            </label>
          </div>
          <div className="group relative mt-3">
            <label htmlFor="volleyball-position" className="block text-xs text-amber-900">
              포지션
            </label>
            <input
              id="volleyball-position"
              type="text"
              autoComplete="off"
              maxLength={50}
              value={volleyballPosition}
              onChange={(event) => setVolleyballPosition(event.target.value)}
              placeholder="예: 세터"
              className="mt-1 w-full min-w-0 rounded-lg border border-amber-100 bg-white p-2 text-sm"
            />
            <SuggestionList
              items={volleyballPositions}
              onSelect={setVolleyballPosition}
              className="hidden rounded-lg group-focus-within:block"
            />
          </div>
        </div>
      )}
      {hasKind("running") && (
        <div className="mt-5 border-t border-amber-100 pt-5">
          <p className="text-xs font-bold text-emerald-800">🏃 러닝</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <label className="text-xs text-gray-600">
              거리 (km)
              <input
                type="number"
                min="0"
                step="0.01"
                value={runningDistanceKm ?? ""}
                placeholder="선택"
                onChange={(event) =>
                  setRunningDistanceKm(
                    event.target.value === ""
                      ? null
                      : Number(event.target.value),
                  )
                }
                className="mt-1 w-full rounded-lg border border-emerald-100 p-2 text-sm"
              />
            </label>
            <label className="text-xs text-gray-600">
              페이스 (분/km)
              <input
                value={runningPace}
                placeholder="예: 5:30"
                onChange={(event) => setRunningPace(event.target.value)}
                className="mt-1 w-full rounded-lg border border-emerald-100 p-2 text-sm"
              />
            </label>
            <label className="text-xs text-gray-600">
              케이던스
              <input
                type="number"
                min="0"
                value={runningCadence ?? ""}
                placeholder="선택"
                onChange={(event) =>
                  setRunningCadence(
                    event.target.value === ""
                      ? null
                      : Number(event.target.value),
                  )
                }
                className="mt-1 w-full rounded-lg border border-emerald-100 p-2 text-sm"
              />
            </label>
          </div>
          <p className="mt-2 text-[10px] text-gray-400">
            모든 항목은 비워 두어도 저장할 수 있어요.
          </p>
        </div>
      )}
      {hasKind("cardio") && (
        <div className="mt-5 border-t border-amber-100 pt-5">
          <p className="text-xs font-bold text-rose-800">🔥 유산소 기구</p>
          <div className="mt-2 space-y-3">
            {cardioDrafts.map((draft, index) => {
              const autoDistance =
                draft.machine === "treadmill" && draft.distanceAuto
                  ? distanceFromSpeed(
                      draft.speedKmh,
                      draft.durationMinutes,
                      draft.durationSeconds,
                    )
                  : null;
              const pace =
                draft.machine === "treadmill"
                  ? (paceFromTimeAndDistance(
                      draft.durationMinutes,
                      draft.durationSeconds,
                      draft.distanceKm,
                    ) ?? paceFromSpeed(draft.speedKmh))
                  : null;
              return (
                <div
                  key={index}
                  className="rounded-xl bg-rose-50 p-3"
                >
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="유산소 기구 종류"
                      value={draft.machine}
                      onChange={(event) =>
                        changeCardioMachine(
                          index,
                          event.target.value as CardioMachine,
                        )
                      }
                      className="min-w-0 flex-1 rounded-lg border border-rose-100 bg-white p-2 text-sm font-bold"
                    >
                      {CARDIO_MACHINES.map((machine) => (
                        <option
                          key={machine}
                          value={machine}
                        >
                          {CARDIO_MACHINE_LABELS[machine]}
                        </option>
                      ))}
                    </select>
                    {cardioDrafts.length > 1 && (
                      <button
                        type="button"
                        aria-label="유산소 기구 삭제"
                        title="기구 삭제"
                        onClick={() =>
                          setCardioDrafts((current) =>
                            current.filter((_, i) => i !== index),
                          )
                        }
                        className="px-1 text-xl font-bold leading-none text-rose-500"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-gray-600">
                    <span className="shrink-0">시간</span>
                    <input
                      type="number"
                      min="0"
                      max="999"
                      inputMode="numeric"
                      aria-label="시간(분)"
                      value={draft.durationMinutes ?? ""}
                      placeholder="0"
                      onChange={(event) =>
                        updateCardio(index, {
                          durationMinutes: nullIfEmpty(event.target.value),
                        })
                      }
                      className="w-full min-w-0 flex-1 rounded-lg border border-rose-100 bg-white p-2 text-sm"
                    />
                    <span className="shrink-0">분</span>
                    <input
                      type="number"
                      min="0"
                      max="59"
                      inputMode="numeric"
                      aria-label="시간(초)"
                      value={draft.durationSeconds ?? ""}
                      placeholder="0"
                      onChange={(event) =>
                        updateCardio(index, {
                          durationSeconds: nullIfEmpty(event.target.value),
                        })
                      }
                      className="w-full min-w-0 flex-1 rounded-lg border border-rose-100 bg-white p-2 text-sm"
                    />
                    <span className="shrink-0">초</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {draft.machine === "treadmill" && (
                      <>
                        <CardioNumberField
                          label="속도 (km/h)"
                          value={draft.speedKmh}
                          step="0.1"
                          onChange={(value) =>
                            updateCardio(index, {speedKmh: value})
                          }
                        />
                        <CardioNumberField
                          label="경사 (%)"
                          value={draft.inclinePercent}
                          step="0.1"
                          onChange={(value) =>
                            updateCardio(index, {inclinePercent: value})
                          }
                        />
                        <CardioNumberField
                          label="거리 (km)"
                          value={draft.distanceKm}
                          step="0.01"
                          onChange={(value) =>
                            updateCardio(index, {
                              distanceKm: value,
                              distanceAuto: value === null,
                            })
                          }
                        />
                      </>
                    )}
                    {(draft.machine === "cycle" ||
                      draft.machine === "elliptical" ||
                      draft.machine === "stepper") && (
                      <CardioNumberField
                        label={
                          draft.machine === "cycle" ? "레벨 · 기어" : "레벨"
                        }
                        value={draft.level}
                        max={99}
                        onChange={(value) =>
                          updateCardio(index, {level: value})
                        }
                      />
                    )}
                    {(draft.machine === "cycle" ||
                      draft.machine === "elliptical") && (
                      <CardioNumberField
                        label="거리 (km)"
                        value={draft.distanceKm}
                        step="0.01"
                        onChange={(value) =>
                          updateCardio(index, {distanceKm: value})
                        }
                      />
                    )}
                    {draft.machine === "cycle" && (
                      <CardioNumberField
                        label="케이던스 (rpm)"
                        value={draft.cadenceRpm}
                        max={999}
                        onChange={(value) =>
                          updateCardio(index, {cadenceRpm: value})
                        }
                      />
                    )}
                    {draft.machine === "stepper" && (
                      <CardioNumberField
                        label="계단 수 (개)"
                        value={draft.steps}
                        max={99999}
                        onChange={(value) =>
                          updateCardio(index, {steps: value})
                        }
                      />
                    )}
                    <CardioNumberField
                      label="칼로리 (kcal)"
                      value={draft.calories}
                      max={9999}
                      onChange={(value) =>
                        updateCardio(index, {calories: value})
                      }
                    />
                  </div>
                  {draft.machine === "treadmill" && (
                    <p className="mt-2 text-[11px] text-rose-800">
                      {pace
                        ? `페이스 ${pace}/km`
                        : "페이스는 속도나 거리와 시간을 넣으면 자동으로 계산돼요."}
                      {autoDistance != null &&
                        " · 거리는 속도 × 시간으로 자동 계산했어요."}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() =>
              setCardioDrafts((current) => [...current, blankCardio()])
            }
            className="mt-2 w-full rounded-xl border border-rose-200 bg-white py-2 text-xs font-bold text-rose-800"
          >
            + 기구 추가
          </button>
          <p className="mt-2 text-[10px] text-gray-400">
            모든 항목은 비워 두어도 저장할 수 있어요.
          </p>
        </div>
      )}
      {GENERIC_KINDS.filter(hasKind).map((kind) => {
        const option = WORKOUT_OPTIONS.find((item) => item.kind === kind)!;
        return (
          <div
            key={kind}
            className="mt-5 border-t border-amber-100 pt-5"
          >
            <p className="text-xs font-bold text-sky-800">{option.label}</p>
            <textarea
              value={genericNotes[kind] ?? ""}
              onChange={(event) =>
                setGenericNotes((current) => ({
                  ...current,
                  [kind]: event.target.value,
                }))
              }
              placeholder={`${option.label.slice(3)} 기록 메모 (선택)`}
              className="mt-2 w-full rounded-xl border border-sky-100 bg-sky-50/40 p-3 text-sm"
            />
          </div>
        );
      })}
      <button
        type="button"
        disabled={saving}
        onClick={save}
        className="btn-primary mt-5 w-full py-3 text-sm disabled:opacity-50"
      >
        {saving ? "저장 중..." : "운동 기록 저장"}
      </button>
      {initial.length > 0 && onDelete && (
        <button
          type="button"
          disabled={saving || deleting}
          onClick={onDelete}
          className="mt-3 w-full py-2 text-sm font-semibold text-rose-500 disabled:opacity-50"
        >
          {deleting ? "삭제 중..." : "이 날짜의 운동 기록 삭제"}
        </button>
      )}
      <Toast
        message={toastMessage}
        onClose={() => setToastMessage(null)}
      />
    </section>
  );
}
