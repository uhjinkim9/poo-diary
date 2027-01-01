"use client";

import {apiClient} from "@/lib/apiClient";
import {AUTH_LOGOUT_EVENT} from "@/components/layout/AuthBootstrap";
import {DiscordReminderSettings} from "@/components/profile/DiscordReminderSettings";
import {GoalModeCard} from "@/components/profile/GoalModeCard";
import {BodyProfileCard} from "@/components/profile/BodyProfileCard";
import {CyclePreferenceCard} from "@/components/profile/CyclePreferenceCard";
import {DataExportCard} from "@/components/profile/DataExportCard";
import {DeleteAccountCard} from "@/components/profile/DeleteAccountCard";
import {useProfile} from "@/hooks/useProfile";
import {useEffect, useState} from "react";

const TIPS = [
  "4형이 가장 이상적인 형태예요 💩",
  "매일 기록하면 건강 패턴을 파악할 수 있어요",
  "수분을 충분히 섭취하면 도움이 돼요",
  "갈색이 가장 정상적인 색상이에요",
];

interface AuthStatus {
  authenticated: boolean;
  mode: "mercury" | "none";
}
export default function ProfilePage() {
  const [auth, setAuth] = useState<AuthStatus | null>(null);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [isSendingFeedback, setIsSendingFeedback] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isDormant, setIsDormant] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [accountDeleted, setAccountDeleted] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setIsDormant(params.get("dormant") === "1");
    setSessionExpired(params.get("session") === "expired");
    setAccountDeleted(params.get("deleted") === "1");
    void apiClient
      .get<AuthStatus>("/auth/status")
      .then(({data}) => setAuth(data))
      .catch(() => setAuth(null));
  }, []);

  function login() {
    const requested = new URLSearchParams(window.location.search).get(
      "returnTo",
    );
    const returnTo =
      requested && requested.startsWith("/") && !requested.startsWith("//")
        ? requested
        : "/profile";
    window.location.assign(
      `/api/auth/oidc/login?returnTo=${encodeURIComponent(returnTo)}`,
    );
  }
  function reactivateDormant() {
    window.location.assign("/api/auth/dormant/reactivate?returnTo=/profile");
  }
  function logout() {
    window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT));
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/api/auth/logout";
    document.body.appendChild(form);
    form.submit();
  }
  async function sendFeedback() {
    const message = feedback.trim();
    if (message.length < 2) {
      setFeedbackMessage("요청 내용을 두 글자 이상 입력해 주세요.");
      return;
    }
    if (!window.confirm("작성한 내용을 개발자에게 전송할까요?")) return;
    setIsSendingFeedback(true);
    setFeedbackMessage(null);
    try {
      await apiClient.post("/feedback", {message});
      setFeedback("");
      setFeedbackMessage("요청을 전송했어요. 소중한 의견 고마워요!");
    } catch {
      setFeedbackMessage(
        "요청을 전송하지 못했어요. 운영 문의 채널 설정 후 다시 시도해 주세요.",
      );
    } finally {
      setIsSendingFeedback(false);
    }
  }

  const loggedIn = auth?.mode === "mercury";
  const {data: profile} = useProfile(loggedIn);
  const tip = TIPS[new Date().getDate() % TIPS.length];
  return (
    <main className="min-h-[100dvh] w-full min-w-0 max-w-md mx-auto overflow-x-hidden p-5 pb-28">
      <header className="pt-10 pb-6">
        <p className="text-xs font-medium text-amber-500 tracking-widest uppercase mb-1">
          Profile
        </p>
        <h1 className="text-3xl font-black text-amber-900">내 정보</h1>
      </header>
      <section className="card mb-4 border border-amber-100 p-5">
        {loggedIn ? (
          <>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100 text-xl">
                ✓
              </span>
              <div>
                <p className="text-sm font-bold text-amber-900">
                  Mercury 계정으로 로그인됨
                </p>
                <p className="text-[11px] text-gray-400">
                  기록은 Mercury Lab 계정에 안전하게 보관돼요.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="mt-4 w-full rounded-2xl border border-gray-200 py-2.5 text-xs font-semibold text-gray-500"
            >
              Mercury 계정 로그아웃
            </button>
          </>
        ) : isDormant ? (
          <>
            <p className="text-xs font-medium text-amber-500 mb-1">
              Poo Diary 휴면 계정
            </p>
            <h2 className="text-lg font-black text-amber-900 mb-2">
              휴면 해제가 필요해요
            </h2>
            <p className="text-xs leading-relaxed text-gray-500 mb-4">
              기록은 그대로 안전하게 보관되어 있어요. Mercury 계정 확인 후
              푸다이어리만 다시 이용할 수 있어요.
            </p>
            <button
              type="button"
              onClick={reactivateDormant}
              className="btn-primary w-full py-3 text-sm"
            >
              휴면 해제하고 계속하기
            </button>
          </>
        ) : (
          <>
            {accountDeleted && (
              <p
                role="status"
                className="mb-3 rounded-xl bg-teal-50 px-3 py-2 text-[11px] font-medium text-teal-700"
              >
                푸 다이어리 앱 계정과 모든 기록이 삭제되었어요. 통합계정은
                그대로이니 다시 로그인하면 새로 시작할 수 있어요.
              </p>
            )}
            {sessionExpired && (
              <p
                role="alert"
                className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700"
              >
                로그인 세션이 만료되었어요. 다시 로그인해 주세요.
              </p>
            )}
            <p className="text-xs font-medium text-amber-500 mb-1">
              Mercury Lab 통합계정
            </p>
            <h2 className="text-lg font-black text-amber-900 mb-2">
              로그인이 필요해요
            </h2>
            <p className="text-xs leading-relaxed text-gray-500 mb-4">
              푸다이어리는 Mercury Lab 계정으로만 이용할 수 있어요.
            </p>
            <button
              type="button"
              onClick={login}
              className="btn-primary w-full py-3 text-sm"
            >
              Mercury 계정으로 로그인
            </button>
          </>
        )}
      </section>
      {loggedIn && <GoalModeCard />}
      {loggedIn && <BodyProfileCard />}
      {loggedIn && <CyclePreferenceCard />}
      {(loggedIn || process.env.NODE_ENV === "development") &&
        profile?.cycleEnabled !== false && <DiscordReminderSettings />}
      <section className="card mt-4 p-5">
        <p className="text-xs font-bold tracking-widest text-amber-500">HELP</p>
        <h2 className="mt-1 text-lg font-black text-amber-900">도움말</h2>
        <div className="mt-4 rounded-2xl bg-amber-50 p-4">
          <p className="text-xs font-bold text-amber-700">오늘의 팁</p>
          <p className="mt-1 text-sm text-amber-900">{tip}</p>
        </div>
        <div className="mt-4">
          <p className="text-xs font-bold text-amber-700">💩 브리스톨 체크</p>
          <div className="mt-3 grid grid-cols-7 gap-1">
            {["🪨", "🟤", "💪", "✨", "💧", "🌊", "🚿"].map((emoji, index) => (
              <div
                key={emoji}
                className="flex flex-col items-center"
              >
                <span className="text-lg">{emoji}</span>
                <span className="text-[10px] font-bold text-amber-600">
                  {index + 1}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px]">
            <span className="text-gray-400">변비</span>
            <span className="font-medium text-amber-600">← 이상적 (4형) →</span>
            <span className="text-gray-400">설사</span>
          </div>
        </div>
        <div className="mt-5 border-t border-amber-100 pt-4">
          <p className="text-sm font-black text-amber-900">
            개발자에게 요청하기
          </p>
          <p className="mt-1 text-xs leading-relaxed text-gray-500">
            불편한 점, 원하는 기능, 오류를 알려 주세요.
          </p>
          {isFeedbackOpen ? (
            <>
              <textarea
                value={feedback}
                onChange={(event) => setFeedback(event.target.value)}
                maxLength={1500}
                rows={5}
                placeholder="예: 기록 화면에서 이런 기능이 필요해요."
                className="mt-3 w-full resize-none rounded-2xl border bg-gray-50 p-3 text-sm text-amber-900 outline-none placeholder:text-gray-300 focus:border-amber-400"
              />
              <div className="mt-2 flex items-center justify-between text-[11px] text-gray-400">
                <span>{feedback.length}/1500</span>
                {feedbackMessage && (
                  <span
                    className={
                      feedbackMessage.startsWith("요청을 전송")
                        ? "text-teal-700"
                        : "text-rose-600"
                    }
                  >
                    {feedbackMessage}
                  </span>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsFeedbackOpen(false);
                    setFeedbackMessage(null);
                  }}
                  className="flex-1 rounded-xl border border-gray-200 py-2.5 text-xs font-bold text-gray-500"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={isSendingFeedback || !loggedIn}
                  onClick={sendFeedback}
                  className="flex-1 rounded-xl bg-amber-800 py-2.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  {isSendingFeedback ? "전송 중..." : "전송"}
                </button>
              </div>
              {!loggedIn && (
                <p className="mt-2 text-[11px] text-rose-600">
                  로그인 후 요청을 전송할 수 있어요.
                </p>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => setIsFeedbackOpen(true)}
              className="mt-3 w-full rounded-xl border border-amber-200 bg-amber-50 py-2.5 text-xs font-bold text-amber-800"
            >
              개발자에게 요청하기
            </button>
          )}
        </div>
      </section>
      {loggedIn && (
        <>
          <DataExportCard cycleEnabled={profile?.cycleEnabled === true} />
          <DeleteAccountCard />
        </>
      )}
    </main>
  );
}
