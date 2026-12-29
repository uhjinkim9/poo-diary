"use client";

import {useCallback, useEffect, useState} from "react";
import {
  AdminRequestError,
  adminApi,
  type AdminActivity,
  type AdminPresence,
} from "@/lib/adminApi";
import {formatAdminDateTime, serviceLabel} from "@/lib/adminFormat";
import {AdminErrorNote, AdminLoadingNote} from "./AdminErrorNote";

const PRESENCE_POLL_MS = 60_000;

export function AdminOverviewPanel({
  onOpenTab,
}: {
  onOpenTab: (tab: "activity" | "accounts" | "access" | "inactive") => void;
}) {
  const [activity, setActivity] = useState<AdminActivity | null>(null);
  const [activityError, setActivityError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [presence, setPresence] = useState<AdminPresence | null>(null);
  const [presenceError, setPresenceError] = useState<unknown>(null);

  const loadActivity = useCallback((signal: AbortSignal) => {
    setActivityError(null);
    return adminApi
      .activity(30, signal)
      .then((data) => {
        if (!signal.aborted) setActivity(data);
      })
      .catch((error: unknown) => {
        if (!signal.aborted) setActivityError(error);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadActivity(controller.signal);
    return () => controller.abort();
  }, [loadActivity, attempt]);

  // 최근 활동 집계는 1분마다 다시 읽는다.
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const next = await adminApi.presence(controller.signal);
        if (!controller.signal.aborted) {
          setPresence(next);
          setPresenceError(null);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof AdminRequestError && error.status === 401) {
          setPresenceError(error);
        } else if (error instanceof AdminRequestError && error.status === 403) {
          setPresence({status: "forbidden"});
        } else {
          setPresence({status: "unavailable"});
        }
      }
      if (!controller.signal.aborted) {
        timer = setTimeout(() => void poll(), PRESENCE_POLL_MS);
      }
    }
    void poll();
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [attempt]);

  const minutes = presence?.status === "ready" ? presence.activeWithinMinutes : 5;

  return (
    <div className="space-y-4">
      <section className="card p-5" aria-labelledby="admin-presence-title">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="admin-presence-title" className="text-base font-black text-amber-950">
              Mercury 실시간 활동
            </h2>
            <p className="mt-0.5 text-xs text-amber-800/70">
              최근 {minutes}분 기준 · 1분마다 갱신
            </p>
          </div>
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
            실시간
          </span>
        </div>

        <div className="mt-4">
          {presenceError ? (
            <AdminErrorNote error={presenceError} onRetry={() => setAttempt((v) => v + 1)} />
          ) : !presence ? (
            <AdminLoadingNote label="활동 집계를 불러오는 중이에요" />
          ) : presence.status === "ready" ? (
            <>
              <dl className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-amber-50/70 p-4">
                  <dt className="text-[11px] font-semibold text-amber-700">
                    활성 사용자
                  </dt>
                  <dd className="mt-1 text-2xl font-black tabular-nums text-amber-950">
                    {presence.activeUsers.toLocaleString("ko-KR")}
                    <span className="ml-0.5 text-sm font-bold">명</span>
                  </dd>
                </div>
                <div className="rounded-2xl bg-amber-50/70 p-4">
                  <dt className="text-[11px] font-semibold text-amber-700">
                    활성 앱 세션
                  </dt>
                  <dd className="mt-1 text-2xl font-black tabular-nums text-amber-950">
                    {presence.activeAppSessions.toLocaleString("ko-KR")}
                    <span className="ml-0.5 text-sm font-bold">개</span>
                  </dd>
                </div>
              </dl>

              <h3 className="mt-4 text-xs font-bold text-amber-900">
                앱별 활성 사용자 · 시간대 분포
              </h3>
              {presence.byService.length === 0 ? (
                <p className="mt-2 text-xs text-amber-800/70">
                  최근 {minutes}분간 활동이 없어요.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {presence.byService.map((service) => (
                    <li
                      key={service.serviceCode}
                      className="rounded-2xl border border-amber-100 bg-white/70 px-4 py-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-bold text-amber-950">
                          {serviceLabel(service.serviceCode)}
                        </span>
                        <span className="font-black tabular-nums text-amber-900">
                          {service.activeUsers.toLocaleString("ko-KR")}명
                        </span>
                      </div>
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {Object.entries(service.timeZones).map(([zone, count]) => (
                          <li
                            key={zone}
                            className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800"
                          >
                            {zone} · {count}명
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[11px] text-gray-400">
                마지막 갱신 {formatAdminDateTime(presence.refreshedAt)} (KST)
              </p>
            </>
          ) : presence.status === "forbidden" ? (
            <p role="status" className="text-xs text-amber-800">
              Mercury 관리자 권한이 있어야 실시간 활동을 볼 수 있어요.
            </p>
          ) : presence.status === "unauthorized" ? (
            <p role="status" className="text-xs text-amber-800">
              Mercury 인증이 만료됐어요. 다시 로그인해 주세요.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800">
              <span>활동 집계를 불러오지 못했어요.</span>
              <button
                type="button"
                onClick={() => setAttempt((v) => v + 1)}
                className="rounded-full border border-amber-200 bg-white px-3 py-1 font-semibold text-amber-800"
              >
                다시 시도
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="card p-5" aria-labelledby="admin-summary-title">
        <h2 id="admin-summary-title" className="text-base font-black text-amber-950">
          최근 30일 요약
        </h2>
        <p className="mt-0.5 text-xs text-amber-800/70">
          배변·식단·운동·주기 기록을 만들거나 수정한 통합 계정을 활성으로
          집계해요. 로그인이나 조회만 한 경우는 제외돼요.
        </p>
        {activityError ? (
          <div className="mt-4">
            <AdminErrorNote error={activityError} onRetry={() => setAttempt((v) => v + 1)} />
          </div>
        ) : !activity ? (
          <div className="mt-4">
            <AdminLoadingNote />
          </div>
        ) : (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-amber-50/70 p-4">
                <dt className="text-[11px] font-semibold text-amber-700">
                  전체 통합 계정
                </dt>
                <dd className="mt-1 text-2xl font-black tabular-nums text-amber-950">
                  {activity.totals.registeredUsers.toLocaleString("ko-KR")}
                  <span className="ml-0.5 text-sm font-bold">명</span>
                </dd>
              </div>
              <div className="rounded-2xl bg-amber-50/70 p-4">
                <dt className="text-[11px] font-semibold text-amber-700">
                  기간 내 활성 사용자
                </dt>
                <dd className="mt-1 text-2xl font-black tabular-nums text-amber-950">
                  {activity.totals.activeUsers.toLocaleString("ko-KR")}
                  <span className="ml-0.5 text-sm font-bold">명</span>
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenTab("activity")}
                className="btn-outline px-4 py-2 text-xs"
              >
                사용자 활성도 보기
              </button>
              <button
                type="button"
                onClick={() => onOpenTab("inactive")}
                className="btn-outline px-4 py-2 text-xs"
              >
                30일 이상 미접속 보기
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
