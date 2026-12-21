"use client";

import Link from "next/link";
import {useParams, useRouter, useSearchParams} from "next/navigation";
import {useState} from "react";
import {useDiaryList} from "@/hooks/useDiary";
import {
  useSaveWorkoutDay,
  useDeleteWorkoutDay,
  useWorkoutDay,
  useWorkouts,
} from "@/hooks/useWorkout";
import {WorkoutEditor} from "@/components/workout/WorkoutEditor";
import {gymNameSuggestions} from "@poo-diary/shared";
import {Toast} from "@/components/ui/Toast";
import {extractApiErrorMessage} from "@/lib/apiError";
import {InBodySummary} from "@/components/inbody/InBodySummary";
import {useInBody} from "@/hooks/useInBody";

const koreaDate = (value: string) =>
  new Date(value).toLocaleDateString("en-CA", {timeZone: "Asia/Seoul"});

export default function DayPage() {
  const {date} = useParams<{date: string}>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isWorkoutOnly = searchParams.get("focus") === "workout";
  const returnHref = isWorkoutOnly
    ? searchParams.get("from") === "diary"
      ? "/diary"
      : "/"
    : "/diary";
  const returnLabel = returnHref === "/diary" ? "기록" : "홈";
  const {data: entries = []} = useDiaryList({from: date, to: date});
  const {data: inBody = [], isError: isInBodyError} = useInBody(!isWorkoutOnly);
  const {data: workouts = [], isLoading: isWorkoutsLoading} =
    useWorkoutDay(date);
  const {data: allWorkouts = []} = useWorkouts();
  const save = useSaveWorkoutDay(date);
  const remove = useDeleteWorkoutDay();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const daily = entries.filter((entry) => koreaDate(entry.recordedAt) === date);
  const measurements = inBody.filter(
    (record) => koreaDate(record.measuredAt) === date,
  );

  return (
    <main className="min-h-[100dvh] max-w-md mx-auto p-5 pb-28">
      <header className="pt-10 pb-6">
        <p className="mt-4 text-xs font-bold tracking-widest text-amber-500">
          {isWorkoutOnly ? "WORKOUT LOG" : "DAILY LOG"}
        </p>
        <h1 className="text-3xl font-black text-amber-900">
          {date.replaceAll("-", ".")}
        </h1>
      </header>
      {!isWorkoutOnly && (
        <section className="card mb-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-amber-500">
                식단 · 배변 기록
              </p>
              <h2 className="mt-1 text-lg font-black text-amber-900">
                오늘의 몸 기록
              </h2>
            </div>
            <Link
              href={`/diary/new?date=${date}`}
              className="rounded-xl bg-amber-800 px-3 py-2 text-xs font-bold text-white"
            >
              + 배변 기록
            </Link>
          </div>
          {daily.length ? (
            <ul className="mt-3 space-y-2">
              {daily.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900"
                >
                  <div className="flex justify-between">
                    <span className="font-bold">
                      💩 브리스톨 {entry.bristolType}형
                    </span>
                    <Link
                      className="text-amber-600"
                      href={`/diary/${entry.id}/edit`}
                    >
                      수정
                    </Link>
                  </div>
                  {entry.mealNote && (
                    <p className="mt-1">🍽️ {entry.mealNote}</p>
                  )}
                  {entry.memo && (
                    <p className="mt-1 text-gray-500">{entry.memo}</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-gray-500">
              아직 배변·식단 기록이 없어요. 기록을 추가해 보세요.
            </p>
          )}
        </section>
      )}
      {!isWorkoutOnly && measurements.length > 0 && (
        <section
          aria-label="인바디 측정"
          className="mb-4"
        >
          <InBodySummary records={measurements} />
        </section>
      )}
      {!isWorkoutOnly && isInBodyError && (
        <p
          role="alert"
          className="mb-4 text-sm text-red-700"
        >
          인바디 기록을 불러오지 못했어요.
        </p>
      )}
      {isWorkoutsLoading ? (
        <section className="card p-5 text-center text-sm text-sky-700">
          운동 기록을 불러오는 중...
        </section>
      ) : (
        <WorkoutEditor
          date={date}
          initial={workouts}
          exerciseSuggestions={[
            ...new Set(
              allWorkouts.flatMap((workout) =>
                workout.strengthSets.map((set) => set.exercise),
              ),
            ),
          ].filter(Boolean)}
          gymSuggestions={gymNameSuggestions(allWorkouts)}
          saving={save.isPending}
          deleting={remove.isPending}
          onDelete={() => {
            if (
              window.confirm(
                "이 날짜의 운동 기록을 모두 삭제할까요? 삭제한 기록은 복구할 수 없어요.",
              )
            ) {
              setErrorMessage(null);
              remove.mutate(date, {
                onSuccess: () => router.push("/diary"),
                onError: (error) =>
                  setErrorMessage(
                    `운동 기록을 삭제하지 못했어요.\n${extractApiErrorMessage(error, "잠시 후 다시 시도해 주세요.")}`,
                  ),
              });
            }
          }}
          onSave={(dto) => {
            setErrorMessage(null);
            save.mutate(dto, {
              onSuccess: () => router.push("/diary"),
              onError: (error) =>
                setErrorMessage(
                  `운동 기록을 저장하지 못했어요.\n${extractApiErrorMessage(error, "잠시 후 다시 시도해 주세요.")}`,
                ),
            });
          }}
        />
      )}
      <Toast
        message={errorMessage}
        onClose={() => setErrorMessage(null)}
      />
    </main>
  );
}
