"use client";

import {useCallback, useEffect, useState} from "react";
import {adminApi, type AdminInactive} from "@/lib/adminApi";
import {
  accountStatusLabel,
  formatAdminDateTime,
} from "@/lib/adminFormat";
import {AdminErrorNote, AdminLoadingNote} from "./AdminErrorNote";

export function AdminInactivePanel() {
  const [after, setAfter] = useState<string | null>(null);
  const [data, setData] = useState<AdminInactive | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(
    (signal: AbortSignal) => {
      setError(null);
      return adminApi
        .inactive({days: 30, after}, signal)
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
    <section className="card p-5" aria-labelledby="admin-inactive-title">
      <h2 id="admin-inactive-title" className="text-base font-black text-amber-950">
        30일 이상 미접속
      </h2>
      <p className="mt-0.5 text-xs leading-relaxed text-amber-800/70">
        실제 접속 기록이 있는 계정만 집계해요. 365일 이상 미접속한 계정은 매일
        새벽 푸 다이어리 휴면으로 전환돼요.
      </p>
      {data && (
        <p className="mt-1 text-[11px] text-amber-800/60">
          기준 시각 {formatAdminDateTime(data.cutoff)} (KST)
        </p>
      )}

      <div className="mt-4">
        {error ? (
          <AdminErrorNote error={error} onRetry={() => setAttempt((v) => v + 1)} />
        ) : !data ? (
          <AdminLoadingNote />
        ) : data.accounts.length === 0 ? (
          <p className="text-xs text-amber-800/70">
            표시할 미접속 계정이 없어요.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-left text-xs">
              <caption className="sr-only">30일 이상 미접속 계정</caption>
              <thead className="text-[11px] text-amber-700">
                <tr>
                  <th scope="col" className="border-b border-amber-100 py-2 pr-3 font-semibold">
                    이메일
                  </th>
                  <th scope="col" className="border-b border-amber-100 py-2 pr-3 font-semibold">
                    마지막 접속 (KST)
                  </th>
                  <th scope="col" className="border-b border-amber-100 py-2 pr-3 text-right font-semibold">
                    미접속 기간
                  </th>
                  <th scope="col" className="border-b border-amber-100 py-2 font-semibold">
                    상태
                  </th>
                </tr>
              </thead>
              <tbody className="text-amber-950">
                {data.accounts.map((account) => {
                  const statusLabel = accountStatusLabel(account.status);
                  return (
                    <tr key={account.id} className="border-b border-amber-50 last:border-b-0">
                      <td className="py-2 pr-3">
                        <span className="break-all font-semibold">
                          {account.email ?? "이메일 미확인"}
                        </span>
                        {account.displayName && (
                          <span className="block text-[10px] text-amber-700">
                            {account.displayName}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2 pr-3 tabular-nums">
                        {formatAdminDateTime(account.lastAccessedAt, "접속 기록 없음")}
                      </td>
                      <td className="whitespace-nowrap py-2 pr-3 text-right tabular-nums">
                        {account.inactiveForDays}일
                      </td>
                      <td className="py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            statusLabel === "휴면"
                              ? "bg-amber-200 text-amber-950"
                              : statusLabel === "활성"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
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
