"use client";

import {useCallback, useEffect, useState} from "react";
import {adminApi, type AdminAccounts} from "@/lib/adminApi";
import {formatAdminDate} from "@/lib/adminFormat";
import {AdminErrorNote, AdminLoadingNote} from "./AdminErrorNote";

export function AdminAccountsPanel({
  date,
  onClearDate,
}: {
  date: string | null;
  onClearDate: () => void;
}) {
  const [after, setAfter] = useState<string | null>(null);
  const [data, setData] = useState<AdminAccounts | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(
    (signal: AbortSignal) => {
      setError(null);
      return adminApi
        .accounts({after, date}, signal)
        .then((next) => {
          if (!signal.aborted) setData(next);
        })
        .catch((caught: unknown) => {
          if (!signal.aborted) setError(caught);
        });
    },
    [after, date],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, attempt]);

  return (
    <section className="card p-5" aria-labelledby="admin-accounts-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="admin-accounts-title" className="text-base font-black text-amber-950">
            {date ? "일별 활성 사용자 계정" : "가입한 통합 계정"}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-amber-800/70">
            {date ? (
              <>
                {date} (KST)에 활성으로 집계된 Mercury 통합 계정이에요.
              </>
            ) : (
              "가입일은 Mercury 통합 계정이 푸 다이어리에 처음 등록된 날짜예요 (KST)."
            )}
          </p>
        </div>
        {date && (
          <button
            type="button"
            onClick={onClearDate}
            className="rounded-full border border-amber-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-800"
          >
            전체 계정 보기
          </button>
        )}
      </div>

      <div className="mt-4">
        {error ? (
          <AdminErrorNote error={error} onRetry={() => setAttempt((v) => v + 1)} />
        ) : !data ? (
          <AdminLoadingNote />
        ) : data.accounts.length === 0 ? (
          <p className="text-xs text-amber-800/70">
            이 페이지에 표시할 계정이 없어요.
          </p>
        ) : (
          <ul className="divide-y divide-amber-50">
            {data.accounts.map((account) => (
              <li key={account.id} className="py-3 first:pt-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="break-all text-sm font-bold text-amber-950">
                    {account.email ?? "이메일 미확인"}
                  </span>
                  {account.displayName && (
                    <span className="text-xs text-amber-700">{account.displayName}</span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-amber-800/70">
                  <code className="break-all rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-900">
                    {account.id}
                  </code>
                  {!date && (
                    <span>
                      가입일 {formatAdminDate(account.createdAt)}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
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
