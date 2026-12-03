"use client";

import { apiClient } from "@/lib/apiClient";
import { DiscordReminderSettings } from "@/components/DiscordReminderSettings";
import { useEffect, useState } from "react";

interface AuthStatus { authenticated: boolean; mode: "mercury" | "none"; }

export default function ProfilePage() {
  const [auth, setAuth] = useState<AuthStatus | null>(null);

  useEffect(() => {
    void apiClient.get<AuthStatus>("/auth/status").then(({ data }) => setAuth(data)).catch(() => setAuth(null));
  }, []);

  function login() { window.location.assign("/api/auth/oidc/login?returnTo=/profile"); }
  function logout() {
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/api/auth/logout";
    document.body.appendChild(form);
    form.submit();
  }

  const loggedIn = auth?.mode === "mercury";
  return <main className="min-h-[100dvh] w-full min-w-0 max-w-md mx-auto overflow-x-hidden p-5 pb-28">
    <header className="pt-10 pb-6"><p className="text-xs font-medium text-amber-500 tracking-widest uppercase mb-1">Profile</p><h1 className="text-3xl font-black text-amber-900">내 정보</h1></header>
    <section className="card mb-4 border border-amber-100 p-5">
      {loggedIn ? <><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100 text-xl">✓</span><div><p className="text-sm font-bold text-amber-900">Mercury 계정으로 로그인됨</p><p className="text-[11px] text-gray-400">기록은 Mercury Lab 계정에 안전하게 보관돼요.</p></div></div><button type="button" onClick={logout} className="mt-4 w-full rounded-2xl border border-gray-200 py-2.5 text-xs font-semibold text-gray-500">Mercury 계정 로그아웃</button></> : <><p className="text-xs font-medium text-amber-500 mb-1">Mercury Lab 통합계정</p><h2 className="text-lg font-black text-amber-900 mb-2">로그인이 필요해요</h2><p className="text-xs leading-relaxed text-gray-500 mb-4">푸다이어리는 Mercury Lab 계정으로만 이용할 수 있어요.</p><button type="button" onClick={login} className="btn-primary w-full py-3 text-sm">Mercury 계정으로 로그인</button></>}
    </section>
    {loggedIn && <DiscordReminderSettings />}
  </main>;
}
