"use client";

import {useState, type FormEvent} from "react";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import type {
  AdviceQuestionsTodayResponse, AskAdviceQuestionRequest, AskAdviceQuestionResponse,
} from "@poo-diary/shared";
import {useProfile} from "@/hooks/useProfile";
import {apiClient} from "@/lib/apiClient";
import {extractApiErrorMessage} from "@/lib/apiError";

const questionKey = ["advice", "questions", "today"] as const;
const suggestions = [
  "요즘 배변 패턴 괜찮아?",
  "목표 대비 식단 뭐가 부족해?",
  "오늘 운동 강도 어느 정도가 좋을까?",
];

export function AdviceQuestions() {
  const [question, setQuestion] = useState("");
  const client = useQueryClient();
  const profile = useProfile();
  const today = useQuery({
    queryKey: questionKey,
    enabled: profile.isSuccess,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    queryFn: async ({signal}) => (await apiClient.get<AdviceQuestionsTodayResponse>(
      "/advice/questions/today", {signal},
    )).data,
  });
  const ask = useMutation({
    mutationFn: async (body: AskAdviceQuestionRequest) =>
      (await apiClient.post<AskAdviceQuestionResponse>("/advice/questions", body)).data,
    onSuccess: async ({item, ...counts}) => {
      setQuestion("");
      await client.cancelQueries({queryKey: questionKey});
      client.setQueryData<AdviceQuestionsTodayResponse>(questionKey, (current) =>
        current ? {...current, ...counts, items: [item, ...current.items]} : current,
      );
      await client.invalidateQueries({queryKey: questionKey});
    },
    onError: () => client.invalidateQueries({queryKey: questionKey}),
  });
  const reset = useMutation({
    mutationFn: async () => (await apiClient.post<AdviceQuestionsTodayResponse>(
      "/advice/questions/today/reset",
    )).data,
    onSuccess: async (response) => {
      ask.reset();
      await client.cancelQueries({queryKey: questionKey});
      client.setQueryData(questionKey, response);
    },
  });
  const data = today.data;
  const busy = ask.isPending || reset.isPending;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!busy && data?.remaining && question.trim()) ask.mutate({question: question.trim()});
  };

  return (
    <section className="card mb-5 p-4" aria-labelledby="advice-questions-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="advice-questions-title" className="text-base font-black text-amber-900">
          AI에게 직접 물어보기
        </h2>
        {profile.isSuccess && data && (
          <div className="flex items-center gap-2">
            <span role="status" className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
              오늘 {data.remaining}/{data.dailyLimit}회 남음
            </span>
            {data.canReset && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("오늘 질문과 답변을 삭제하고 질문권을 초기화할까요?")) reset.mutate();
                }}
                className="text-xs font-semibold text-red-700 underline disabled:opacity-50"
              >
                {reset.isPending ? "초기화 중…" : "테스트 초기화"}
              </button>
            )}
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-gray-600">최근 7일 기록과 목표를 바탕으로 답해 드려요.</p>
      {!profile.isSuccess ? (
        <p className="mt-2 text-xs text-gray-600">
          {profile.isPending ? "질문권을 확인하고 있어요." : "Mercury 계정으로 로그인해 주세요."}
        </p>
      ) : today.isPending ? (
        <p role="status" className="mt-2 text-xs text-gray-600">질문권을 확인하고 있어요.</p>
      ) : !data ? (
        <p role="alert" className="mt-2 text-xs text-gray-600">
          질문권을 불러오지 못했어요.{" "}
          <button type="button" className="underline" onClick={() => void today.refetch()}>다시 확인</button>
        </p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button key={suggestion} type="button" disabled={busy}
                className="rounded-full border border-amber-200 px-3 py-1.5 text-xs text-amber-900 disabled:opacity-50"
                onClick={() => setQuestion(suggestion)}>
                {suggestion}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="mt-3">
            <label htmlFor="advice-question" className="block text-xs font-bold text-amber-900">질문</label>
            <textarea id="advice-question" rows={3} maxLength={200} value={question} disabled={busy}
              placeholder="식단, 운동, 배변 기록에 대해 궁금한 점을 적어 주세요."
              onChange={(event) => setQuestion(event.target.value)} aria-describedby="advice-question-count"
              className="mt-1 w-full rounded-lg border border-amber-200 bg-white p-2 text-sm" />
            <div className="flex items-center justify-between">
              <span id="advice-question-count" className="text-xs text-gray-600">{question.length}/200자</span>
              <button type="submit" disabled={busy || data.remaining === 0 || !question.trim()}
                className="btn-primary px-3 py-2 text-xs disabled:opacity-50">
                {ask.isPending ? "답변 작성 중…" : "질문 보내기"}
              </button>
            </div>
          </form>
          {(ask.isError || reset.isError) && (
            <p role="alert" className="mt-2 text-xs text-red-700">
              {reset.isError
                ? extractApiErrorMessage(reset.error, "질문권을 초기화하지 못했어요.")
                : extractApiErrorMessage(ask.error, "답변을 받지 못했어요. 다시 시도해 주세요.")}
            </p>
          )}
          {data.items.length > 0 && (
            <ul aria-label="오늘의 질문과 답변" className="mt-4 space-y-2">
              {data.items.map((item) => (
                <li key={item.id} className="break-words rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                  <p className="font-bold">{item.question}</p>
                  <p className="mt-1 whitespace-pre-wrap leading-relaxed">{item.answer}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
