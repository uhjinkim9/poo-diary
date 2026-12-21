"use client";

import Link from "next/link";
import { DEFAULT_GOAL_MODE } from "@poo-diary/shared";
import { AnalyticsHeader } from "@/components/analysis/AnalyticsHeader";
import { InBodyStats } from "@/components/inbody/InBodyStats";
import { useProfile } from "@/hooks/useProfile";

export default function InBodyStatsPage() {
  const { data: profile } = useProfile();

  return (
    <main className="mx-auto min-h-[100dvh] max-w-md p-5">
      <AnalyticsHeader
        title="인바디 분석"
        action={
          <Link
            href="/inbody/new"
            className="shrink-0 rounded-xl bg-inbody-700 px-3 py-2 text-xs font-bold text-white"
          >
            + 인바디 기록
          </Link>
        }
      />
      <Link href="/stats" className="mb-4 inline-block text-sm font-semibold text-inbody-700">
        ← 통계
      </Link>
      <InBodyStats goalMode={profile?.goalMode ?? DEFAULT_GOAL_MODE} />
    </main>
  );
}
