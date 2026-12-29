"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {useCallback, useEffect, useRef, useState} from "react";
import {useProfile} from "@/hooks/useProfile";
import {MoreNav} from "./MoreNav";

const NAV_ITEMS = [
  {href: "/", label: "홈", icon: "🏠"},
  {href: "/diary", label: "기록", icon: "📋"},
  {href: "#record", label: "", icon: "+"},
  {href: "/stats", label: "분석", icon: "📊"},
];

export function BottomNav() {
  const pathname = usePathname();
  const isAdminPage = pathname === "/admin" || pathname.startsWith("/admin/");
  const {data: profile} = useProfile(!isAdminPage);
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  const [moreMenuPath, setMoreMenuPath] = useState<string | null>(null);
  const setMoreMenuOpen = useCallback((open: boolean) => {
    setMoreMenuPath(open ? pathname : null);
    if (open) setIsQuickMenuOpen(false);
  }, [pathname]);
  const quickMenuRef = useRef<HTMLDivElement>(null);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
  }).format(new Date());
  const [recordDate, setRecordDate] = useState(today);

  useEffect(() => {
    const openQuickRecord = (event: Event) => {
      const date = (event as CustomEvent<{date?: string}>).detail?.date;
      setRecordDate(date || today);
      setMoreMenuPath(null);
      setIsQuickMenuOpen(true);
    };
    window.addEventListener("poo-diary:open-quick-record", openQuickRecord);
    return () =>
      window.removeEventListener(
        "poo-diary:open-quick-record",
        openQuickRecord,
      );
  }, [today]);

  useEffect(() => {
    const closeOnOutsidePress = (event: MouseEvent | TouchEvent) => {
      if (
        isQuickMenuOpen &&
        !quickMenuRef.current?.contains(event.target as Node)
      )
        setIsQuickMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsidePress);
    document.addEventListener("touchstart", closeOnOutsidePress);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsidePress);
      document.removeEventListener("touchstart", closeOnOutsidePress);
    };
  }, [isQuickMenuOpen]);

  // 관리자 콘솔은 일반 앱 내비게이션과 분리된 화면이다.
  if (isAdminPage) return null;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-md border-t border-amber-100 pb-safe">
      <div className="max-w-md mx-auto flex items-end justify-around px-2 h-16">
        {NAV_ITEMS.map((item) => {
          const isRecord = item.href === "#record";
          const isActive = pathname === item.href;

          if (isRecord) {
            return (
              <div
                key={item.href}
                ref={quickMenuRef}
                className="relative flex flex-col items-center -mt-5"
              >
                {isQuickMenuOpen && (
                  <div className="absolute bottom-16 left-1/2 flex -translate-x-1/2 items-end gap-2 whitespace-nowrap">
                    <Link
                      href={`/diary/new?date=${recordDate}`}
                      onClick={() => setIsQuickMenuOpen(false)}
                      aria-label="배변 기록"
                      className="group flex flex-col items-center gap-1"
                    >
                      <span className="rounded-full bg-white px-3 py-2 text-2xl shadow-lg ring-1 ring-amber-100 transition-transform group-active:scale-90">
                        💩
                      </span>
                      <span className="rounded-full bg-amber-800 px-2 py-1 text-[10px] font-bold text-white shadow">
                        배변
                      </span>
                    </Link>
                    <Link
                      href={`/day/${recordDate}?focus=workout`}
                      onClick={() => setIsQuickMenuOpen(false)}
                      aria-label="운동 기록"
                      className="group flex flex-col items-center gap-1"
                    >
                      <span className="rounded-full bg-white px-3 py-2 text-2xl shadow-lg ring-1 ring-sky-100 transition-transform group-active:scale-90">
                        💪
                      </span>
                      <span className="rounded-full bg-sky-700 px-2 py-1 text-[10px] font-bold text-white shadow">
                        운동
                      </span>
                    </Link>
                    <Link
                      href={`/food?date=${recordDate}`}
                      onClick={() => setIsQuickMenuOpen(false)}
                      aria-label="식단 기록"
                      className="group flex flex-col items-center gap-1"
                    >
                      <span className="rounded-full bg-white px-3 py-2 text-2xl shadow-lg ring-1 ring-emerald-100 transition-transform group-active:scale-90">
                        🍽️
                      </span>
                      <span className="rounded-full bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white shadow">
                        식단
                      </span>
                    </Link>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRecordDate(today);
                    setMoreMenuPath(null);
                    setIsQuickMenuOpen((open) => !open);
                  }}
                  aria-label={
                    isQuickMenuOpen ? "기록 메뉴 닫기" : "빠른 기록 메뉴 열기"
                  }
                  aria-expanded={isQuickMenuOpen}
                  className="w-14 h-14 bg-amber-800 rounded-full flex items-center justify-center text-white shadow-lg shadow-amber-800/30 active:scale-90 transition-transform"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-7 w-7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>
              </div>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center gap-0.5 pt-2 w-16"
            >
              <span
                className={`text-xl transition-transform ${isActive ? "scale-110" : ""}`}
              >
                {item.icon}
              </span>
              <span
                className={`text-xs font-medium transition-colors ${isActive ? "text-amber-800" : "text-gray-400"}`}
              >
                {item.label}
              </span>
              {isActive && (
                <span className="w-1 h-1 rounded-full bg-amber-800 mt-0.5" />
              )}
            </Link>
          );
        })}
        <MoreNav
          open={moreMenuPath === pathname}
          onOpenChange={setMoreMenuOpen}
          pathname={pathname}
          cycleEnabled={profile?.cycleEnabled ?? true}
        />
      </div>
    </nav>
  );
}
