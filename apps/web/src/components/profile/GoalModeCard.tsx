"use client";

import {GOAL_MODES, GOAL_MODE_LABELS, type GoalMode} from "@poo-diary/shared";
import {useProfile, useUpdateProfile} from "@/hooks/useProfile";

const DESCRIPTIONS: Record<GoalMode, string> = {
  loss: "체지방 감소 · 근육 유지",
  maintain: "체성분 밸런스 · 컨디션 관리",
  gain: "체중 · 골격근량 증가",
};

export function GoalModeCard() {
  const profile = useProfile();
  const update = useUpdateProfile();

  return (
    <section
      className="card mb-4 border border-amber-100 p-5"
      aria-labelledby="goal-mode-title"
    >
      <h2
        id="goal-mode-title"
        className="text-lg font-black text-amber-900"
      >
        나의 목표
      </h2>
      <p className="mt-1 text-xs text-gray-600">
        선택한 목표를 인바디와 식단 분석에 반영해요.
      </p>
      <div
        className="mt-3 grid grid-cols-3 gap-1.5"
        role="group"
        aria-labelledby="goal-mode-title"
      >
        {GOAL_MODES.map((mode) => {
          const selected = profile.data?.goalMode === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={selected}
              disabled={!profile.data || update.isPending}
              onClick={() => {
                if (!selected) update.mutate({goalMode: mode});
              }}
              className={`rounded-xl border px-1.5 py-2.5 text-center disabled:opacity-60 ${selected ? "border-amber-700 bg-amber-100 text-amber-950" : "border-amber-100 bg-amber-50/50 text-amber-900"}`}
            >
              <span className="block text-sm font-bold">
                {GOAL_MODE_LABELS[mode]}
              </span>
              <span className="mt-1 block break-keep text-[11px] leading-snug">
                {DESCRIPTIONS[mode]}
              </span>
            </button>
          );
        })}
      </div>
      {profile.isPending && (
        <p
          role="status"
          className="mt-2 text-xs text-gray-600"
        >
          목표를 불러오는 중이에요.
        </p>
      )}
      {profile.isError && (
        <p
          role="alert"
          className="mt-2 text-xs text-red-700"
        >
          목표를 불러오지 못했어요.{" "}
          <button
            type="button"
            className="font-bold underline"
            onClick={() => void profile.refetch()}
          >
            다시 시도
          </button>
        </p>
      )}
      {update.isPending && (
        <p
          role="status"
          className="mt-2 text-xs text-gray-600"
        >
          목표를 저장하는 중이에요.
        </p>
      )}
      {update.isSuccess && (
        <p
          role="status"
          className="mt-2 text-xs text-emerald-800"
        >
          목표를 저장했어요.
        </p>
      )}
      {update.isError && (
        <p
          role="alert"
          className="mt-2 text-xs text-red-700"
        >
          목표를 저장하지 못했어요. 다시 선택해 주세요.
        </p>
      )}
    </section>
  );
}
