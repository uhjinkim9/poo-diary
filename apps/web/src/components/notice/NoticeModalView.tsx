"use client";

import Link from "next/link";
import {useEffect, useRef} from "react";
import {
  toggleHideSelection,
  type NoticeCloseReason,
  type NoticeHideSelection,
} from "@/lib/noticeFormat";

export type NoticeModalNotice = {
  title: string;
  body: string;
  thumbnailUrl: string | null;
  allowHideDay: boolean;
  allowHideWeek: boolean;
  ctaLabel: string | null;
  ctaUrl: string | null;
};

type Props = {
  notice: NoticeModalNotice;
  selection: NoticeHideSelection;
  onToggleHide: (next: NoticeHideSelection) => void;
  /** reason: 닫기 버튼·ESC·바깥 클릭. 닫기 동작은 호출한 쪽이 정한다. */
  onClose: (reason: NoticeCloseReason) => void;
  busy?: boolean;
  /** 어드민 미리보기일 때 안내 띠를 보여준다. */
  preview?: boolean;
};

/**
 * 홈 팝업 공지 모달(표현만 담당). 홈과 어드민 미리보기가 같은 컴포넌트를 쓴다.
 * 제목·본문은 React 텍스트로만 렌더링하고(HTML 해석 없음) 줄바꿈은 그대로 살린다.
 */
export function NoticeModalView({
  notice,
  selection,
  onToggleHide,
  onClose,
  busy = false,
  preview = false,
}: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  // ESC 처리와 포커스 복원은 마운트·언마운트 때 한 번만 붙인다.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current("escape");
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus?.();
    };
  }, []);

  const oneTime = !notice.allowHideDay && !notice.allowHideWeek;
  const external = notice.ctaUrl?.startsWith("https://") ?? false;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-5">
      <div
        className="absolute inset-0 bg-amber-950/45"
        aria-hidden="true"
        data-testid="notice-backdrop"
        onMouseDown={() => onClose("backdrop")}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="popup-notice-title"
        aria-describedby="popup-notice-body"
        className="card relative z-10 max-h-[85dvh] w-full max-w-sm overflow-y-auto rounded-3xl border-amber-100 shadow-xl"
      >
        {preview && (
          <p className="bg-amber-100/80 px-5 py-1.5 text-center text-[11px] font-bold text-amber-800">
            미리보기 · 홈 화면에 이렇게 보여요
          </p>
        )}
        {notice.thumbnailUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={notice.thumbnailUrl}
            alt=""
            className="h-40 w-full bg-amber-50 object-cover"
          />
        )}
        <div className="p-5">
          <p className="text-[11px] font-black tracking-[0.2em] text-amber-500">
            NOTICE
          </p>
          <h2
            id="popup-notice-title"
            className="mt-1 break-words text-xl font-black leading-snug text-amber-950"
          >
            {notice.title}
          </h2>
          <p
            id="popup-notice-body"
            className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-amber-900"
          >
            {notice.body}
          </p>

          {notice.ctaUrl && notice.ctaLabel && (
            <div className="mt-5">
              {preview ? (
                // 미리보기에서는 버튼 모양만 보여 주고 화면을 떠나지 않는다.
                <span className="btn-primary block w-full py-3 text-center text-sm">
                  {notice.ctaLabel}
                </span>
              ) : external ? (
                <a
                  href={notice.ctaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary block w-full py-3 text-center text-sm"
                >
                  {notice.ctaLabel}
                </a>
              ) : (
                <Link
                  href={notice.ctaUrl}
                  className="btn-primary block w-full py-3 text-center text-sm"
                >
                  {notice.ctaLabel}
                </Link>
              )}
            </div>
          )}

          {(notice.allowHideDay || notice.allowHideWeek) && (
            <div className="mt-5 space-y-2 rounded-2xl bg-amber-50/80 p-3">
              {notice.allowHideDay && (
                <label className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-amber-700"
                    checked={selection === "day"}
                    onChange={() => onToggleHide(toggleHideSelection(selection, "day"))}
                  />
                  하루 동안 보지 않기
                </label>
              )}
              {notice.allowHideWeek && (
                <label className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-amber-700"
                    checked={selection === "week"}
                    onChange={() => onToggleHide(toggleHideSelection(selection, "week"))}
                  />
                  일주일 동안 보지 않기
                </label>
              )}
            </div>
          )}

          {oneTime && (
            <p className="mt-4 rounded-2xl bg-amber-50/80 p-3 text-xs font-semibold text-amber-800">
              한 번 닫으면 이 공지는 다시 보이지 않아요.
            </p>
          )}

          <button
            ref={closeRef}
            type="button"
            disabled={busy}
            onClick={() => onClose("button")}
            className="btn-outline mt-4 w-full py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-60"
          >
            {busy ? "처리 중…" : "닫기"}
          </button>
        </div>
      </div>
    </div>
  );
}
