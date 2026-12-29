"use client";

import {ADMIN_LOGIN_URL, AdminRequestError} from "@/lib/adminApi";

/** 관리자 API 호출 실패를 세션 만료·권한·일시 오류로 나눠 안내한다. */
export function AdminErrorNote({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const status = error instanceof AdminRequestError ? error.status : undefined;
  if (status === 401) {
    return (
      <p role="status" className="text-xs text-amber-800">
        세션이 만료됐어요.{" "}
        <button
          type="button"
          onClick={() => window.location.replace(ADMIN_LOGIN_URL)}
          className="font-bold underline underline-offset-2"
        >
          다시 로그인
        </button>
      </p>
    );
  }
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 text-xs text-amber-800">
      <span>
        {status === 403
          ? "Mercury 관리자 권한이 필요해요."
          : "데이터를 불러오지 못했어요. 잠시 후 다시 시도해 주세요."}
      </span>
      {onRetry && status !== 403 && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full border border-amber-200 bg-white px-3 py-1 font-semibold text-amber-800"
        >
          다시 시도
        </button>
      )}
    </div>
  );
}

export function AdminLoadingNote({label = "불러오는 중이에요"}: {label?: string}) {
  return (
    <p role="status" className="animate-pulse text-xs text-amber-700/70">
      {label}…
    </p>
  );
}
