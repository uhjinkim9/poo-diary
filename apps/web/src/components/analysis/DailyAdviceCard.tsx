"use client";

import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import type {DailyAdvice, TodayAdviceResponse} from "@poo-diary/shared";
import {getDailyAdvicePeriod} from "@poo-diary/shared";
import {useEffect, useState} from "react";
import {useProfile} from "@/hooks/useProfile";
import {API_AI_TIMEOUT_MS, apiClient} from "@/lib/apiClient";
import {extractApiErrorMessage} from "@/lib/apiError";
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
  const basis = advice.recordBasis;
  return (
    <div className="mt-4 space-y-3">
      {basis && (
        <p className="text-xs leading-relaxed text-gray-600">
          <b className="text-amber-900">팁에 사용한 기록</b> 최근 14일 배변{" "}
          {basis.bowelEntries}건
          {basis.noBowelDays > 0 && `(배변 없음 ${basis.noBowelDays}일)`}
          {" · "}식단 {basis.meals}끼(태그 {basis.taggedMeals}끼) · 운동{" "}
          {basis.workouts}회
          {basis.inBodyDate && ` · 인바디 ${basis.inBodyDate} 측정`}
        </p>
      )}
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
  const [adviceDate, setAdviceDate] = useState(
    () => getDailyAdvicePeriod().adviceDate,
  );

  useEffect(() => {
    let timer: number;
    function refreshPeriod() {
      window.clearTimeout(timer);
      const now = new Date();
      const period = getDailyAdvicePeriod(now);
      setAdviceDate(period.adviceDate);
      timer = window.setTimeout(refreshPeriod, period.resetsAt - now.getTime());
    }
    refreshPeriod();
    window.addEventListener("focus", refreshPeriod);
    document.addEventListener("visibilitychange", refreshPeriod);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refreshPeriod);
      document.removeEventListener("visibilitychange", refreshPeriod);
    };
  }, []);

  const today = useQuery({
    queryKey: [...adviceKey, adviceDate],
    enabled: profile.isSuccess,
    queryFn: async ({signal}) =>
      (await apiClient.get<TodayAdviceResponse>("/advice/today", {signal}))
        .data,
    retry: false,
    refetchInterval: 5 * 60_000,
  });
  const generate = useMutation({
    mutationFn: async ({
      refresh = false,
    }: {
      date: string;
      refresh?: boolean;
    }) =>
      (
        await apiClient.post<TodayAdviceResponse>(
          refresh ? "/advice/today/generate?refresh=1" : "/advice/today/generate",
          undefined,
          {timeout: API_AI_TIMEOUT_MS},
        )
      ).data,
    onMutate: () => client.cancelQueries({queryKey: adviceKey}),
    onSuccess: (response) => {
      if (response.advice) {
        client.setQueryData(
          [...adviceKey, response.advice.adviceDate],
          response,
        );
      }
    },
  });
  if (!profile.isSuccess) {
    if (!standalone) return null;
    return (
      <p
        className="card mb-5 p-4 text-sm text-gray-600"
        role="status"
      >
        {profile.isPending ? (
          "오늘의 팁을 확인하고 있어요."
        ) : (
          <>
            오늘의 팁을 보려면{" "}
            <Link
              href="/profile"
              className="font-semibold text-amber-800 underline"
            >
              Mercury 계정으로 로그인
            </Link>
            해 주세요.
          </>
        )}
      </p>
    );
  }

  const advice =
    today.data?.advice?.adviceDate === adviceDate ? today.data.advice : null;
  if (advice) {
    const refreshing = generate.isPending && generate.variables?.refresh;
    return (
      <>
        {advice.stale && (
          <section
            className="card mb-3 flex flex-wrap items-center justify-between gap-2 border border-amber-200 bg-amber-50 p-3"
            aria-label="새 기록 안내"
          >
            <p className="text-xs font-semibold leading-relaxed text-amber-900">
              새 기록이 추가되어 다시 분석할 수 있어요
            </p>
            <button
              type="button"
              disabled={generate.isPending}
              className="rounded-full bg-amber-800 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"
              onClick={() => generate.mutate({date: adviceDate, refresh: true})}
            >
              {refreshing ? "다시 분석 중…" : "다시 분석"}
            </button>
            {generate.isError &&
              generate.variables?.date === adviceDate && (
                <p
                  role="alert"
                  className="w-full text-xs text-red-700"
                >
                  {extractApiErrorMessage(
                    generate.error,
                    "잠시 후 다시 시도해 주세요.",
                  )}
                </p>
              )}
          </section>
        )}
        <details
          className="card mb-5 p-4"
          open={
            standalone || generate.data?.advice?.id === advice.id || undefined
          }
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
      </>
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
            한국시간 오전 8시에 새 발행일로 넘어가요. 버튼을 누르면 이번 팁을
            만들 수 있어요.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-gray-600">
            팁을 만들 때 최근 기록의 요약을 Google Gemini에 보내요.
          </p>
          <button
            type="button"
            disabled={generate.isPending}
            className="btn-primary mt-3 px-3 py-2 text-xs disabled:opacity-50"
            onClick={() => generate.mutate({date: adviceDate})}
          >
            {generate.isPending ? "생성 중…" : "AI 팁 생성"}
          </button>
          {generate.isError && generate.variables?.date === adviceDate && (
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
