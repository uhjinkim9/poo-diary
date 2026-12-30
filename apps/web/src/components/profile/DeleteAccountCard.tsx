"use client";

import {useState} from "react";
import {apiClient} from "@/lib/apiClient";
import {extractApiErrorMessage} from "@/lib/apiError";
import {AUTH_LOGOUT_EVENT} from "@/lib/authEvents";

const CONFIRM_PHRASE = "탈퇴";

export function DeleteAccountCard() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canDelete = !isDeleting && confirmText.trim() === CONFIRM_PHRASE;

  function resetConfirmation() {
    setConfirmOpen(false);
    setConfirmText("");
    setErrorMessage(null);
  }

  async function deleteAccount() {
    if (!canDelete) return;
    if (
      !window.confirm(
        "푸 다이어리의 모든 기록과 앱 계정을 영구 삭제할까요? 이 작업은 되돌릴 수 없어요.",
      )
    ) {
      return;
    }
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      await apiClient.delete("/users/me", {timeout: 30_000});
      window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT));
      // 서버에서 세션 쿠키를 만료했으므로 프로필을 다시 열어 로그인 전 화면으로 전환한다.
      window.location.assign("/profile?deleted=1");
    } catch (error) {
      setErrorMessage(
        extractApiErrorMessage(
          error,
          "앱 탈퇴 처리에 실패했어요. 잠시 후 다시 시도해 주세요.",
        ),
      );
      setIsDeleting(false);
    }
  }

  return (
    <section
      className="card mt-4 border border-rose-100 p-5"
      aria-labelledby="delete-account-title"
    >
      <p className="text-xs font-bold tracking-widest text-rose-500">
        ACCOUNT
      </p>
      <h2
        id="delete-account-title"
        className="mt-1 text-lg font-black text-amber-900"
      >
        앱 탈퇴 및 데이터 삭제
      </h2>
      <div className="mt-3 rounded-2xl bg-rose-50 p-3 text-xs leading-relaxed text-rose-800">
        <p className="font-bold">
          앱을 탈퇴하면 푸 다이어리의 모든 기록과 앱 계정이 영구 삭제되며 되돌릴
          수 없어요.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>식단·운동·배변·인바디·월경 주기 기록</li>
          <li>디스코드 리마인더 설정과 발송 기록</li>
          <li>AI 데일리 조언과 AI 질문 기록</li>
          <li>푸 다이어리 앱 계정</li>
        </ul>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-gray-500">
        Mercury Lab 통합계정(Keycloak) 자체는 삭제되지 않아요. 씀씀이표 등 다른
        Mercury Lab 서비스는 그대로 이용할 수 있어요.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-gray-500">
        필요한 기록이 있다면 탈퇴 전에 위의 내보내기로 먼저 보관해 주세요.
      </p>

      {!confirmOpen ? (
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          className="mt-4 w-full rounded-2xl border border-rose-200 bg-white py-2.5 text-xs font-bold text-rose-600"
        >
          앱 탈퇴 및 데이터 삭제
        </button>
      ) : (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
          <label
            htmlFor="delete-account-confirm"
            className="block text-xs font-bold text-rose-800"
          >
            계속하려면 아래에 <span className="font-black">탈퇴</span>를
            입력해 주세요.
          </label>
          <input
            id="delete-account-confirm"
            type="text"
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
            disabled={isDeleting}
            autoComplete="off"
            placeholder="탈퇴"
            className="mt-2 w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm text-amber-900 outline-none placeholder:text-gray-300 focus:border-rose-400"
          />
          {errorMessage && (
            <p role="alert" className="mt-2 text-xs text-rose-600">
              {errorMessage}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={resetConfirmation}
              disabled={isDeleting}
              className="flex-1 rounded-xl border border-gray-200 bg-white py-2.5 text-xs font-bold text-gray-500 disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="button"
              disabled={!canDelete}
              onClick={() => void deleteAccount()}
              className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white disabled:opacity-40"
            >
              {isDeleting ? "탈퇴 처리 중…" : "영구 삭제"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
