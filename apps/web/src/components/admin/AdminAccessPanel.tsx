"use client";

import {useCallback, useEffect, useState} from "react";
import {adminApi, type AdminAccessLogs} from "@/lib/adminApi";
import {accessEventLabel, formatAdminDateTime} from "@/lib/adminFormat";
import {AdminErrorNote, AdminLoadingNote} from "./AdminErrorNote";

export function AdminAccessPanel() {
  const [after, setAfter] = useState<string | null>(null);
  const [data, setData] = useState<AdminAccessLogs | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(
    (signal: AbortSignal) => {
      setError(null);
      return adminApi
        .accessLogs(after, signal)
        .then((next) => {
          if (!signal.aborted) setData(next);
        })
        .catch((caught: unknown) => {
          if (!signal.aborted) setError(caught);
        });
    },
    [after],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, attempt]);

  return (
    <section className="card p-5" aria-labelledby="admin-access-title">
      <h2 id="admin-access-title" className="text-base font-black text-amber-950">
        사용자 접속 기록
      </h2>
      <p className="mt-0.5 text-xs leading-relaxed text-amber-800/70">
        로그인과 앱 진입 기록을 최신순으로 보여줘요 · 한국 시간(KST)
      </p>

      <div className="mt-4">
        {error ? (
          <AdminErrorNote error={error} onRetry={() => setAttempt((v) => v + 1)} />
        ) : !data ? (
          <AdminLoadingNote />
        ) : data.logs.length === 0 ? (
          <p className="text-xs text-amber-800/70">표시할 접속 기록이 없어요.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[26rem] text-left text-xs">
              <caption className="sr-only">최근 접속 기록</caption>
              <thead className="text-[11px] text-amber-700">
                <tr>
                  <th scope="col" className="border-b border-amber-100 py-2 pr-3 font-semibold">
                    시각
                  </th>
                  <th scope="col" className="border-b border-amber-100 py-2 pr-3 font-semibold">
                    이벤트
                  </th>
                  <th scope="col" className="border-b border-amber-100 py-2 font-semibold">
                    통합 계정
                  </th>
                </tr>
              </thead>
              <tbody className="text-amber-950">
                {data.logs.map((log) => (
                  <tr key={log.id} className="border-b border-amber-50 last:border-b-0">
                    <td className="whitespace-nowrap py-2 pr-3 tabular-nums">
                      {formatAdminDateTime(log.createdAt)}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          accessEventLabel(log.eventType) === "로그인"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {accessEventLabel(log.eventType)}
                      </span>
                    </td>
                    <td className="py-2">
                      <span className="break-all font-semibold">
                        {log.email ?? "이메일 미확인"}
                      </span>
                      {log.displayName && (
                        <span className="ml-1 text-amber-700">· {log.displayName}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(after || data?.nextCursor) && (
        <div className="mt-4 flex items-center justify-between gap-2 text-xs font-semibold text-amber-800">
          {after ? (
            <button
              type="button"
              onClick={() => setAfter(null)}
              className="rounded-full border border-amber-200 bg-white px-3 py-1.5"
            >
              ← 첫 페이지
            </button>
          ) : (
            <span />
          )}
          {data?.nextCursor && (
            <button
              type="button"
              onClick={() => setAfter(data.nextCursor)}
              className="rounded-full border border-amber-200 bg-white px-3 py-1.5"
            >
              다음 페이지 →
            </button>
          )}
        </div>
      )}
    </section>
  );
}
