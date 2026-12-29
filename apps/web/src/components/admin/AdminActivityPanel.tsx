"use client";

import {useCallback, useEffect, useState} from "react";
import {adminApi, type AdminActivity} from "@/lib/adminApi";
import {AdminErrorNote, AdminLoadingNote} from "./AdminErrorNote";

export function AdminActivityPanel({
  onSelectDate,
}: {
  onSelectDate: (date: string) => void;
}) {
  const [data, setData] = useState<AdminActivity | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback((signal: AbortSignal) => {
    setError(null);
    return adminApi
      .activity(30, signal)
      .then((next) => {
        if (!signal.aborted) setData(next);
      })
      .catch((caught: unknown) => {
        if (!signal.aborted) setError(caught);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, attempt]);

  return (
    <section className="card p-5" aria-labelledby="admin-activity-title">
      <h2 id="admin-activity-title" className="text-base font-black text-amber-950">
        사용자 활성도
      </h2>
      <p className="mt-0.5 text-xs leading-relaxed text-amber-800/70">
        최근 30일 · 한국 시간(KST). 배변·식단·운동·주기 기록을 만들거나 수정한
        통합 계정을 활성으로 집계해요. 로그인이나 조회만 한 경우는 제외돼요.
        날짜를 누르면 그날 활성 사용자 계정을 볼 수 있어요.
      </p>

      {error ? (
        <div className="mt-4">
          <AdminErrorNote error={error} onRetry={() => setAttempt((v) => v + 1)} />
        </div>
      ) : !data ? (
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
                {data.totals.registeredUsers.toLocaleString("ko-KR")}
                <span className="ml-0.5 text-sm font-bold">명</span>
              </dd>
            </div>
            <div className="rounded-2xl bg-amber-50/70 p-4">
              <dt className="text-[11px] font-semibold text-amber-700">
                기간 내 활성 사용자
              </dt>
              <dd className="mt-1 text-2xl font-black tabular-nums text-amber-950">
                {data.totals.activeUsers.toLocaleString("ko-KR")}
                <span className="ml-0.5 text-sm font-bold">명</span>
              </dd>
            </div>
          </dl>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[22rem] text-left text-sm">
              <caption className="pb-2 text-left text-xs font-bold text-amber-900">
                일별 사용자 지표 · {data.range.startDate} ~ {data.range.endDate} (KST)
              </caption>
              <thead className="text-[11px] text-amber-700">
                <tr>
                  <th scope="col" className="border-b border-amber-100 py-2 pr-3 font-semibold">
                    날짜
                  </th>
                  <th scope="col" className="border-b border-amber-100 py-2 pr-3 text-right font-semibold">
                    신규 사용자
                  </th>
                  <th scope="col" className="border-b border-amber-100 py-2 text-right font-semibold">
                    활성 사용자
                  </th>
                </tr>
              </thead>
              <tbody className="tabular-nums text-amber-950">
                {[...data.daily]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((day) => (
                    <tr key={day.date} className="border-b border-amber-50 last:border-b-0">
                      <th scope="row" className="py-2 pr-3 font-medium">
                        {day.activeUsers > 0 ? (
                          <button
                            type="button"
                            onClick={() => onSelectDate(day.date)}
                            className="font-semibold text-amber-800 underline decoration-amber-300 underline-offset-4"
                            aria-label={`${day.date} 활성 사용자 계정 보기`}
                          >
                            {day.date}
                          </button>
                        ) : (
                          <span className="text-amber-800/70">{day.date}</span>
                        )}
                      </th>
                      <td className="py-2 pr-3 text-right">{day.newUsers}</td>
                      <td className="py-2 text-right font-bold">{day.activeUsers}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
