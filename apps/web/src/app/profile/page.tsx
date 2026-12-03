"use client";

import { apiClient } from "@/lib/apiClient";
import { DiscordReminderSettings } from "@/components/DiscordReminderSettings";
import { useEffect, useState } from "react";

const TIPS = ["4형이 가장 이상적인 형태예요 💩", "매일 기록하면 건강 패턴을 파악할 수 있어요", "수분을 충분히 섭취하면 도움이 돼요", "갈색이 가장 정상적인 색상이에요"];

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
  const tip = TIPS[new Date().getDate() % TIPS.length];
  return <main className="min-h-[100dvh] w-full min-w-0 max-w-md mx-auto overflow-x-hidden p-5 pb-28">
    <header className="pt-10 pb-6"><p className="text-xs font-medium text-amber-500 tracking-widest uppercase mb-1">Profile</p><h1 className="text-3xl font-black text-amber-900">내 정보</h1></header>
    <section className="card mb-4 border border-amber-100 p-5">
      {loggedIn ? <><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100 text-xl">✓</span><div><p className="text-sm font-bold text-amber-900">Mercury 계정으로 로그인됨</p><p className="text-[11px] text-gray-400">기록은 Mercury Lab 계정에 안전하게 보관돼요.</p></div></div><button type="button" onClick={logout} className="mt-4 w-full rounded-2xl border border-gray-200 py-2.5 text-xs font-semibold text-gray-500">Mercury 계정 로그아웃</button></> : <><p className="text-xs font-medium text-amber-500 mb-1">Mercury Lab 통합계정</p><h2 className="text-lg font-black text-amber-900 mb-2">로그인이 필요해요</h2><p className="text-xs leading-relaxed text-gray-500 mb-4">푸다이어리는 Mercury Lab 계정으로만 이용할 수 있어요.</p><button type="button" onClick={login} className="btn-primary w-full py-3 text-sm">Mercury 계정으로 로그인</button></>}
    </section>
    {loggedIn && <DiscordReminderSettings />}
    <section className="card mt-4 p-5"><p className="text-xs font-bold tracking-widest text-amber-500">HELP</p><h2 className="mt-1 text-lg font-black text-amber-900">도움말</h2><div className="mt-4 rounded-2xl bg-amber-50 p-4"><p className="text-xs font-bold text-amber-700">오늘의 팁</p><p className="mt-1 text-sm text-amber-900">{tip}</p></div><div className="mt-4"><p className="text-xs font-bold text-amber-700">💩 브리스톨 체크</p><div className="mt-3 grid grid-cols-7 gap-1">{["🪨", "🟤", "💪", "✨", "💧", "🌊", "🚿"].map((emoji, index) => <div key={emoji} className="flex flex-col items-center"><span className="text-lg">{emoji}</span><span className="text-[10px] font-bold text-amber-600">{index + 1}</span></div>)}</div><div className="mt-1 flex justify-between text-[10px]"><span className="text-gray-400">변비</span><span className="font-medium text-amber-600">← 이상적 (4형) →</span><span className="text-gray-400">설사</span></div></div></section>
  </main>;
}
