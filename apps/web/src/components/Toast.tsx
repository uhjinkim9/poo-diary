"use client";

import { useEffect, useRef } from "react";

/** 화면 아래에 잠깐 떠서 저장 실패·입력 오류를 알려 주는 토스트. */
export function Toast({
  message,
  onClose,
  autoHideMs = 6000,
}: {
  message: string | null;
  onClose?: () => void;
  autoHideMs?: number;
}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => onCloseRef.current?.(), autoHideMs);
    return () => window.clearTimeout(timer);
  }, [message, autoHideMs]);

  if (!message) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex justify-center px-5"
    >
      <div className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl bg-rose-600 px-4 py-3 text-sm font-medium text-white shadow-2xl">
        <p className="min-w-0 flex-1 whitespace-pre-line break-words">
          {message}
        </p>
        {onClose && (
          <button
            type="button"
            aria-label="알림 닫기"
            onClick={onClose}
            className="shrink-0 text-lg font-bold leading-none text-white/80"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
