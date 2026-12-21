"use client";

import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import type {DailyAdvice, TodayAdviceResponse} from "@poo-diary/shared";
import {useProfile} from "@/hooks/useProfile";
import {apiClient} from "@/lib/apiClient";
import {extractApiErrorMessage} from "@/lib/apiError";
import {kstToday} from "@/lib/calendarEvents";
import Link from "next/link";

const adviceKey = ["advice", "today"] as const;

function AdviceDetails({
  advice,
  cycleEnabled,
}: {
  advice: DailyAdvice;
  cycleEnabled: boolean;
}) {
  const {
    nutritionAndMeals: nutrition,
    workoutAndRest: workout,
    gutAndCycleNote: notes,
  } = advice;
  return (
    <div className="mt-4 space-y-3">
      <section className="rounded-2xl bg-amber-50 p-3">
        <h3 className="font-bold text-amber-900">식사 방향</h3>
        <dl className="mt-2 space-y-1.5 text-xs leading-relaxed text-amber-950">
          <div>
            <dt className="inline font-semibold">탄수화물·단백질·지방</dt>{" "}
            <dd className="inline">{nutrition.macroDirection}</dd>
          </div>
          <div>
            <dt className="inline font-semibold">열량</dt>{" "}
            <dd className="inline">{nutrition.energyDirection}</dd>
          </div>
          <div>
            <dt className="inline font-semibold">식사량</dt>{" "}
            <dd className="inline">{nutrition.portionGuide}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs font-semibold text-amber-900">예시 메뉴</p>
        <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-amber-950">
          {nutrition.menuExamples.map((menu, index) => (
            <li key={index}>{menu}</li>
          ))}
        </ul>
      </section>
      <section className="rounded-2xl bg-sky-50 p-3">
        <h3 className="font-bold text-sky-900">운동과 휴식</h3>
        <dl className="mt-2 space-y-1.5 text-xs leading-relaxed text-sky-950">
          <div>
            <dt className="inline font-semibold">주간 횟수</dt>{" "}
            <dd className="inline">{workout.weeklyFrequency}</dd>
          </div>
          <div>
            <dt className="inline font-semibold">오늘 강도</dt>{" "}
            <dd className="inline">{workout.todayIntensity}</dd>
          </div>
          <div>
            <dt className="inline font-semibold">휴식</dt>{" "}
            <dd className="inline">{workout.restTiming}</dd>
          </div>
        </dl>
      </section>
      <section className="rounded-2xl bg-emerald-50 p-3">
        <h3 className="font-bold text-emerald-950">장 컨디션</h3>
        <p className="mt-2 text-xs leading-relaxed text-emerald-950">
          {notes.gutNote}
        </p>
        {cycleEnabled && notes.cycleNote && (
          <p className="mt-2 text-xs leading-relaxed text-emerald-950">
            <b>주기 참고</b> {notes.cycleNote}
          </p>
        )}
      </section>
      <p className="text-xs leading-relaxed text-gray-600">
        Gemini가 생성한 일상 웰니스 참고 정보예요. 진단이나 치료 판단에는 사용할
        수 없어요.
      </p>
    </div>
  );
}

export function DailyAdviceCard({standalone = false}: {standalone?: boolean}) {
  const profile = useProfile();
  const client = useQueryClient();
  const today = useQuery({
    queryKey: adviceKey,
    enabled: profile.isSuccess,
    queryFn: async () =>
      (await apiClient.get<TodayAdviceResponse>("/advice/today")).data,
    retry: false,
    refetchInterval: 5 * 60_000,
  });
  const generate = useMutation({
    mutationFn: async () =>
      (await apiClient.post<TodayAdviceResponse>("/advice/today/generate"))
        .data,
    onMutate: () => client.cancelQueries({queryKey: adviceKey}),
    onSuccess: (response) => client.setQueryData(adviceKey, response),
  });
  if (!profile.isSuccess) {
    if (!standalone) return null;
    return (
      <p className="card mb-5 p-4 text-sm text-gray-600" role="status">
        {profile.isPending ? "오늘의 팁을 확인하고 있어요." : (
          <>오늘의 팁을 보려면 <Link href="/profile" className="font-semibold text-amber-800 underline">Mercury 계정으로 로그인</Link>해 주세요.</>
        )}
      </p>
    );
  }

  const advice =
    today.data?.advice?.adviceDate === kstToday() ? today.data.advice : null;
  if (advice) {
    return (
      <details
        className="card mb-5 p-4"
        open={standalone || generate.isSuccess || undefined}
      >
        <summary className="cursor-pointer text-sm font-black text-amber-900">
          {standalone ? "오늘의 요약" : "오늘의 AI 팁"}
          <span className="mt-2 block text-sm font-medium leading-relaxed text-amber-950">
            {advice.summary}
          </span>
        </summary>
        <AdviceDetails
          advice={advice}
          cycleEnabled={profile.data.cycleEnabled}
        />
      </details>
    );
  }

  return (
    <section
      className="card mb-5 p-4"
      aria-labelledby="daily-advice-title"
    >
      <h2
        id="daily-advice-title"
        className="text-sm font-black text-amber-900"
      >
        {standalone ? "오늘의 발행 상태" : "오늘의 AI 팁"}
      </h2>
      {today.isPending ? (
        <p
          role="status"
          className="mt-2 text-xs text-gray-600"
        >
          오늘의 팁을 확인하고 있어요.
        </p>
      ) : today.isError ? (
        <p
          role="alert"
          className="mt-2 text-xs text-gray-600"
        >
          팁을 불러오지 못했어요.{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void today.refetch()}
          >
            다시 확인
          </button>
        </p>
      ) : today.data?.available ? (
        <>
          <p className="mt-2 text-xs leading-relaxed text-gray-600">
            오늘 팁이 아직 없어요. 테스트 버튼으로 오전 8시를 기다리지 않고 바로
            받아볼 수 있어요.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-gray-600">
            팁을 만들 때 최근 기록의 요약을 Google Gemini에 보내요.
          </p>
          <button
            type="button"
            disabled={generate.isPending}
            className="btn-primary mt-3 px-3 py-2 text-xs disabled:opacity-50"
            onClick={() => generate.mutate()}
          >
            {generate.isPending ? "생성 중…" : "지금 팁 생성 테스트"}
          </button>
          {generate.isError && (
            <p
              role="alert"
              className="mt-2 text-xs text-red-700"
            >
              {extractApiErrorMessage(
                generate.error,
                "잠시 후 다시 시도해 주세요.",
              )}{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => void today.refetch()}
              >
                다시 확인
              </button>
            </p>
          )}
        </>
      ) : (
        <p className="mt-2 text-xs text-gray-600">
          서버에 Gemini API 키가 설정되면 팁을 생성할 수 있어요.
        </p>
      )}
    </section>
  );
}
