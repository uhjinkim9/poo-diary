"use client";

import Link from "next/link";
import {useCallback, useEffect, useState} from "react";
import {AdminDashboard} from "@/components/admin/AdminDashboard";
import {
  ADMIN_LOGIN_URL,
  ADMIN_RELOGIN_URL,
  type AdminMe,
} from "@/lib/adminApi";

type AdminPageState =
  | {kind: "loading"}
  | {kind: "redirecting"}
  | {kind: "forbidden"; email: string | null}
  | {kind: "error"}
  | {kind: "ready"; me: AdminMe};

export default function AdminPage() {
  const [state, setState] = useState<AdminPageState>({kind: "loading"});
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setState({kind: "loading"});
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch("/api/admin/me", {
          credentials: "include",
          cache: "no-store",
          headers: {Accept: "application/json"},
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          // 앱 세션이 없다. 기존 OIDC 로그인 흐름으로 보내고 로그인 후 /admin으로 돌아온다.
          setState({kind: "redirecting"});
          window.location.replace(ADMIN_LOGIN_URL);
          return;
        }
        if (response.status === 403) {
          const body = (await response.json().catch(() => null)) as
            | {email?: unknown}
            | null;
          setState({
            kind: "forbidden",
            email: typeof body?.email === "string" ? body.email : null,
          });
          return;
        }
        if (!response.ok) throw new Error();
        setState({kind: "ready", me: (await response.json()) as AdminMe});
      } catch {
        if (controller.signal.aborted) return;
        setState({kind: "error"});
      }
    }
    void check();
    return () => controller.abort();
  }, [attempt]);

  if (state.kind === "ready") {
    return <AdminDashboard me={state.me} />;
  }

  return (
    <main className="mx-auto flex min-h-[80dvh] w-full max-w-md items-center justify-center px-5 py-10">
      {state.kind === "forbidden" ? (
        <section className="card w-full p-7 text-center">
          <p className="mb-3 text-4xl" aria-hidden="true">
            🔒
          </p>
          <h1 className="text-lg font-black text-amber-950">
            관리자 권한이 없어요
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-amber-800/80">
            푸 다이어리 관리자 콘솔은 Mercury 관리자(<code>mercury-admin</code>)
            역할이 있는 Keycloak 계정으로만 사용할 수 있어요.
            {state.email && (
              <>
                <br />
                현재 로그인된 계정:{" "}
                <strong className="break-all text-amber-900">{state.email}</strong>
              </>
            )}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => window.location.replace(ADMIN_RELOGIN_URL)}
              className="btn-primary w-full py-3 text-sm"
            >
              관리자 계정으로 다시 로그인
            </button>
            <Link href="/" className="btn-outline w-full py-3 text-sm">
              Poo Diary 홈으로
            </Link>
          </div>
        </section>
      ) : state.kind === "error" ? (
        <section className="card w-full p-7 text-center">
          <p className="mb-3 text-4xl" aria-hidden="true">
            ⚠️
          </p>
          <h1 className="text-lg font-black text-amber-950">
            관리자 콘솔을 불러오지 못했어요
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-amber-800/80">
            잠시 후 다시 시도해 주세요. 계속 안 되면 Poo Diary 홈에서 다시
            로그인해 주세요.
          </p>
          <button
            type="button"
            onClick={retry}
            className="btn-primary mt-5 w-full py-3 text-sm"
          >
            다시 시도
          </button>
        </section>
      ) : (
        <section className="card w-full p-7 text-center" aria-live="polite">
          <p className="mb-3 text-4xl" aria-hidden="true">
            🔐
          </p>
          <h1 className="text-lg font-black text-amber-950">
            {state.kind === "redirecting"
              ? "관리자 로그인으로 이동하는 중이에요"
              : "관리자 콘솔을 확인하는 중이에요"}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-gray-400">
            Mercury 계정의 관리자 권한을 확인하고 있어요.
          </p>
        </section>
      )}
    </main>
  );
}
