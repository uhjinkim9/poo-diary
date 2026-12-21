"use client";

import Link from "next/link";
import { DEFAULT_GOAL_MODE } from "@poo-diary/shared";
import { InBodyStats } from "@/components/inbody/InBodyStats";
import { useProfile } from "@/hooks/useProfile";

export default function InBodyStatsPage() {
  const { data: profile } = useProfile();

  return (
    <main className="mx-auto min-h-[100dvh] max-w-md p-5">
      <Link href="/stats" className="mb-4 mt-5 inline-block text-sm font-semibold text-inbody-700">
        ← 통계
      </Link>
      <InBodyStats goalMode={profile?.goalMode ?? DEFAULT_GOAL_MODE} />
    </main>
  );
}
