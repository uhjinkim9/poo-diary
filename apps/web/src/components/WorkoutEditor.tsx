"use client";

import { useMemo, useState } from "react";
import type {
  BodyPart,
  SaveWorkoutDayDto,
  StrengthSet,
  WorkoutSession,
  WorkoutKind,
} from "@poo-diary/shared";

const PARTS: BodyPart[] = ["가슴", "어깨", "등", "엉덩이", "허벅지"];
const WORKOUT_OPTIONS: Array<{ kind: WorkoutKind; label: string }> = [
  { kind: "strength", label: "🏋️ 헬스" },
  { kind: "climbing", label: "🧗 클라이밍" },
  { kind: "running", label: "🏃 러닝" },
  { kind: "walking", label: "🚶 걷기" },
  { kind: "cycling", label: "🚴 자전거" },
  { kind: "swimming", label: "🏊 수영" },
  { kind: "yoga", label: "🧘 요가" },
  { kind: "pilates", label: "🤸 필라테스" },
  { kind: "ball-sports", label: "🏸 구기 운동" },
  { kind: "other", label: "📝 기타" },
];
const GENERIC_KINDS: WorkoutKind[] = [
  "walking",
  "cycling",
  "swimming",
  "yoga",
  "pilates",
  "ball-sports",
  "other",
];
// 처음 헬스를 기록하는 사람도 대표 동작을 바로 찾을 수 있게 기본으로 제공해요.
const DEFAULT_STRENGTH_EXERCISES = [
  "스쿼트",
  "컨벤셔널 데드리프트",
  "벤치 프레스",
  "오버헤드 숄더 프레스",
];
type ExerciseDraft = {
  exercise: string;
  sets: Array<Pick<StrengthSet, "weightKg" | "reps">>;
};
const blankSet = (previous?: Pick<StrengthSet, "weightKg" | "reps">) => ({
  weightKg: previous?.weightKg ?? null,
  reps: previous?.reps ?? 10,
});
const toExercises = (sets: StrengthSet[]): ExerciseDraft[] => {
  const grouped = new Map<string, ExerciseDraft>();
  sets.forEach((set) => {
    const group = grouped.get(set.exercise) ?? {
      exercise: set.exercise,
      sets: [],
    };
    group.sets.push({ weightKg: set.weightKg ?? null, reps: set.reps });
    grouped.set(set.exercise, group);
  });
  return grouped.size
    ? [...grouped.values()]
    : [{ exercise: "", sets: [blankSet()] }];
};

export function WorkoutEditor({
  date,
  initial,
  exerciseSuggestions,
  onSave,
  onDelete,
  saving,
  deleting,
}: {
  date: string;
  initial: WorkoutSession[];
  exerciseSuggestions: string[];
  onSave: (dto: SaveWorkoutDayDto) => void;
  onDelete?: () => void;
  saving: boolean;
  deleting?: boolean;
}) {
  const strength = initial.find((item) => item.kind === "strength");
  const climbing = initial.find((item) => item.kind === "climbing");
  const running = initial.find((item) => item.kind === "running");
  const [selectedKinds, setSelectedKinds] = useState<WorkoutKind[]>(
    initial.map((item) => item.kind),
  );
  const [parts, setParts] = useState<BodyPart[]>(strength?.bodyParts ?? []);
  const [exercises, setExercises] = useState<ExerciseDraft[]>(
    toExercises(strength?.strengthSets ?? []),
  );
  const [levels, setLevels] = useState<number[]>(
    Array.from(
      { length: 10 },
      (_, i) =>
        climbing?.climbingResults.find((r) => r.level === i + 1)
          ?.successCount ?? 0,
    ),
  );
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
  const [note, setNote] = useState(strength?.note ?? "");
  const [focusedExerciseIndex, setFocusedExerciseIndex] = useState<
    number | null
  >(null);
  const hasKind = (kind: WorkoutKind) => selectedKinds.includes(kind);
  const toggleKind = (kind: WorkoutKind) =>
    setSelectedKinds((current) =>
      current.includes(kind)
        ? current.filter((item) => item !== kind)
        : [...current, kind],
    );
  const updateExercise = (
    exerciseIndex: number,
    patch: Partial<ExerciseDraft>,
  ) =>
    setExercises((current) =>
      current.map((exercise, index) =>
        index === exerciseIndex ? { ...exercise, ...patch } : exercise,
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
                i === setIndex ? { ...set, ...patch } : set,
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
            ? { ...exercise, sets: [blankSet()] }
            : {
                ...exercise,
                sets: exercise.sets.filter((_, i) => i !== setIndex),
              },
      ),
    );
  const removeExercise = (exerciseIndex: number) =>
    setExercises((current) =>
      current.length === 1
        ? [{ exercise: "", sets: [blankSet()] }]
        : current.filter((_, index) => index !== exerciseIndex),
    );
  const matchingExercises = useMemo(
    () =>
      exercises.map((exercise) =>
        exercise.exercise.trim().length >= 1
          ? exerciseSuggestions
              .concat(DEFAULT_STRENGTH_EXERCISES)
              .filter((name, index, names) => names.indexOf(name) === index)
              .filter((name) =>
                name
                  .toLocaleLowerCase()
                  .includes(exercise.exercise.trim().toLocaleLowerCase()),
              )
              .filter((name) => name !== exercise.exercise.trim())
              .slice(0, 5)
          : [],
      ),
    [exerciseSuggestions, exercises],
  );
  const save = () => {
    const sessions: SaveWorkoutDayDto["sessions"] = [];
    const strengthSets = exercises.flatMap((exercise) =>
      exercise.exercise.trim()
        ? exercise.sets.map((set, index) => ({
            exercise: exercise.exercise.trim(),
            setNumber: index + 1,
            ...set,
            weightKg: set.weightKg ?? 0,
          }))
        : [],
    );
    // 동작·세트가 비어 있어도 "헬스를 했다"는 날짜 기록은 남긴다.
    if (hasKind("strength"))
      sessions.push({ kind: "strength", bodyParts: parts, note, strengthSets });
    if (hasKind("climbing"))
      sessions.push({
        kind: "climbing",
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
    GENERIC_KINDS.filter(hasKind).forEach((kind) =>
      sessions.push({ kind, note: genericNotes[kind]?.trim() || undefined }),
    );
    onSave({ sessions });
  };

  return (
    <section className="card p-5">
      <p className="text-xs font-bold tracking-widest text-amber-500">
        운동 기록 · {date}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {WORKOUT_OPTIONS.map(({ kind, label }) => (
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
            🏋️ 헬스 · 운동 부위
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
            placeholder="헬스 메모 (선택)"
            className="mt-3 w-full rounded-xl border border-amber-100 p-2 text-xs"
          />
          <div className="mt-4 space-y-3">
            {exercises.map((exercise, exerciseIndex) => (
              <div key={exerciseIndex} className="rounded-xl bg-amber-50 p-3">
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
                      <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-amber-100 bg-white shadow-lg">
                        {matchingExercises[exerciseIndex].map((name) => (
                          <li key={name}>
                            <button
                              type="button"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => {
                                updateExercise(exerciseIndex, {
                                  exercise: name,
                                });
                                setFocusedExerciseIndex(null);
                              }}
                              className="w-full px-3 py-2 text-left text-sm text-amber-900 active:bg-amber-50"
                            >
                              {name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                </div>
                {exercise.sets.map((set, setIndex) => (
                  <div
                    key={setIndex}
                    className="mt-2 flex items-center gap-2 text-xs"
                  >
                    <span className="w-10 font-bold">{setIndex + 1}세트</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={set.weightKg ?? ""}
                      onBlur={() => {
                        if (set.weightKg === null)
                          updateSet(exerciseIndex, setIndex, { weightKg: 0 });
                      }}
                      onChange={(event) =>
                        updateSet(exerciseIndex, setIndex, {
                          weightKg:
                            event.target.value === ""
                              ? null
                              : Number(event.target.value),
                        })
                      }
                      placeholder="kg"
                      className="w-20 rounded-lg border p-2"
                    />
                    <span>kg</span>
                    <input
                      type="number"
                      min="1"
                      value={set.reps}
                      onChange={(event) =>
                        updateSet(exerciseIndex, setIndex, {
                          reps: Number(event.target.value),
                        })
                      }
                      className="w-20 rounded-lg border p-2"
                    />
                    <span>회</span>
                    <button
                      type="button"
                      aria-label={`${setIndex + 1}세트 삭제`}
                      title="세트 삭제"
                      onClick={() => removeSet(exerciseIndex, setIndex)}
                      className="ml-auto px-1 text-lg font-bold leading-none text-rose-500"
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
          <button
            type="button"
            onClick={() =>
              setExercises((current) => [
                ...current,
                { exercise: "", sets: [blankSet()] },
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
      {GENERIC_KINDS.filter(hasKind).map((kind) => {
        const option = WORKOUT_OPTIONS.find((item) => item.kind === kind)!;
        return (
          <div key={kind} className="mt-5 border-t border-amber-100 pt-5">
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
    </section>
  );
}
