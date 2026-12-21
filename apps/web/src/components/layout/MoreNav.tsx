"use client";

import Link from "next/link";
import {useEffect, useRef} from "react";
import styles from "./MoreNav.module.css";

const ITEMS = [
  {href: "/profile", label: "내 프로필", icon: "👤"},
  {href: "/advice", label: "오늘의 AI 팁", icon: "✨"},
  {href: "/stats/inbody", label: "인바디", icon: "⚖️"},
  {href: "/cycle", label: "주기", icon: "🌙"},
];

export function MoreNav({open, onOpenChange, pathname, cycleEnabled}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pathname: string;
  cycleEnabled: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = ITEMS.filter((item) => cycleEnabled || item.href !== "/cycle");
  const active = items.some((item) => item.href === pathname);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        onOpenChange(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onOpenChange(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={container} className="relative flex w-16 justify-center">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="footer-more-menu"
        onClick={() => onOpenChange(!open)}
        className={`flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 text-xs font-medium ${open || active ? "bg-amber-100 text-amber-900" : "text-gray-400"}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 fill-current">
          <circle cx="5" cy="12" r="1.7" />
          <circle cx="12" cy="12" r="1.7" />
          <circle cx="19" cy="12" r="1.7" />
        </svg>
        더보기
      </button>
      {open && (
        <div
          id="footer-more-menu"
          className={`${styles.bubble} absolute bottom-[calc(100%+0.875rem)] right-0 w-64 max-w-[calc(100vw-1rem)] rounded-3xl border border-amber-100 bg-white p-2 shadow-xl`}
        >
          <span aria-hidden="true" className="absolute -bottom-1.5 right-[1.625rem] h-3 w-3 rotate-45 border-b border-r border-amber-100 bg-white" />
          <div className="flex items-center justify-between px-3 pb-1 pt-1">
            <span className="text-sm font-black text-amber-950">더보기</span>
            <button
              type="button"
              aria-label="더보기 닫기"
              className="grid h-8 w-8 place-items-center rounded-lg text-gray-600 hover:bg-amber-50"
              onClick={() => {onOpenChange(false); trigger.current?.focus();}}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <ul>
            {items.map(({href, label, icon}) => {
              const selected = pathname === href;
              return (
                <li key={href} className={href === "/stats/inbody" ? "mt-1 border-t border-amber-100 pt-1" : undefined}>
                  <Link
                    href={href}
                    aria-current={selected ? "page" : undefined}
                    onClick={() => onOpenChange(false)}
                    className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold text-amber-950 transition-colors hover:bg-amber-50 ${selected ? "bg-amber-100" : ""}`}
                  >
                    <span aria-hidden="true" className="w-5 text-center text-base">{icon}</span>
                    <span className="flex-1">{label}</span>
                    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 text-amber-700" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m6 4 4 4-4 4" />
                    </svg>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
