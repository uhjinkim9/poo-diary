"use client";

import Link from "next/link";
import {useState} from "react";
import type {AdminMe} from "@/lib/adminApi";
import {AUTH_LOGOUT_EVENT} from "@/lib/authEvents";
import {AdminAccessPanel} from "./AdminAccessPanel";
import {AdminAccountsPanel} from "./AdminAccountsPanel";
import {AdminActivityPanel} from "./AdminActivityPanel";
import {AdminInactivePanel} from "./AdminInactivePanel";
import {AdminNoticesPanel} from "./AdminNoticesPanel";
import {AdminOverviewPanel} from "./AdminOverviewPanel";

type AdminTab =
  | "overview"
  | "accounts"
  | "activity"
  | "access"
  | "inactive"
  | "notices";

const TABS: {id: AdminTab; label: string}[] = [
  {id: "overview", label: "운영 현황"},
  {id: "activity", label: "사용자 활성도"},
  {id: "accounts", label: "가입한 통합 계정"},
  {id: "access", label: "사용자 접속 기록"},
  {id: "inactive", label: "30일 이상 미접속"},
  {id: "notices", label: "팝업 공지"},
];

export function AdminDashboard({me}: {me: AdminMe}) {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [accountsDate, setAccountsDate] = useState<string | null>(null);

  function openAccountsForDate(date: string) {
    setAccountsDate(date);
    setTab("accounts");
  }

  function openAllAccounts() {
    setAccountsDate(null);
    setTab("accounts");
  }

  function logout() {
    window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT));
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/api/auth/logout";
    document.body.appendChild(form);
    form.submit();
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-black tracking-[0.22em] text-amber-600">
            POO DIARY ADMIN
          </p>
          <h1 className="mt-1 text-2xl font-black text-amber-950">
            💩 운영 대시보드
          </h1>
          <p className="mt-1 text-xs text-amber-800/70">
            Mercury 통합 계정과 푸 다이어리 사용 현황을 확인해요.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className="max-w-[16rem] truncate rounded-full border border-amber-200 bg-white px-3 py-1.5 font-semibold text-amber-900"
            title={me.email ?? me.mercuryUserId}
          >
            {me.email ?? me.displayName ?? me.mercuryUserId}
          </span>
          <Link href="/" className="btn-outline px-3 py-1.5">
            Poo Diary
          </Link>
          <button type="button" onClick={logout} className="btn-outline px-3 py-1.5">
            로그아웃
          </button>
        </div>
      </header>

      <nav aria-label="관리자 메뉴" className="mt-6">
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <li key={item.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (item.id === "accounts") setAccountsDate(null);
                    setTab(item.id);
                  }}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                    active
                      ? "bg-amber-800 text-white shadow-sm"
                      : "border border-amber-200 bg-white/70 text-amber-900 hover:bg-amber-50"
                  }`}
                >
                  {item.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-4">
        {tab === "overview" && (
          <AdminOverviewPanel
            onOpenTab={(next) => {
              if (next === "activity") setTab("activity");
              else if (next === "accounts") openAllAccounts();
              else setTab(next);
            }}
          />
        )}
        {tab === "activity" && <AdminActivityPanel onSelectDate={openAccountsForDate} />}
        {tab === "accounts" && (
          <AdminAccountsPanel
            key={accountsDate ?? "all"}
            date={accountsDate}
            onClearDate={openAllAccounts}
          />
        )}
        {tab === "access" && <AdminAccessPanel />}
        {tab === "inactive" && <AdminInactivePanel />}
        {tab === "notices" && <AdminNoticesPanel />}
      </div>
    </main>
  );
}
