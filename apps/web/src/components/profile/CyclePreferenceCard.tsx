"use client";

import {useProfile, useUpdateProfile} from "@/hooks/useProfile";

export function CyclePreferenceCard() {
  const profile = useProfile();
  const update = useUpdateProfile();

  return (
    <section className="card mb-4 p-5">
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-black text-amber-900">
            생리 주기 관리 사용
          </span>
          <span className="mt-1 block text-xs text-gray-600">
            끄면 주기 메뉴와 주기 분석이 숨겨지고, AI 팁의 주기 참고 정보도
            빠져요.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          className="h-5 w-5 shrink-0 accent-rose-600 disabled:opacity-50"
          checked={profile.data?.cycleEnabled ?? true}
          disabled={!profile.data || update.isPending}
          onChange={(event) =>
            update.mutate({cycleEnabled: event.target.checked})
          }
        />
      </label>
      {(profile.isError || update.isError) && (
        <p
          role="alert"
          className="mt-2 text-xs text-red-700"
        >
          주기 설정을 반영하지 못했어요.{" "}
          {profile.isError && (
            <button
              type="button"
              className="font-bold underline"
              onClick={() => void profile.refetch()}
            >
              다시 시도
            </button>
          )}
        </p>
      )}
    </section>
  );
}
