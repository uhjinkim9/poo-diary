"use client";

import { DiaryForm } from "@/components/diary/DiaryForm";
import { useCreateDiary } from "@/hooks/useDiary";
import { useCycles } from "@/hooks/useCycle";
import { useProfile } from "@/hooks/useProfile";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

function dateAtCurrentTime(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const now = new Date();
  return new Date(
    year,
    month - 1,
    day,
    now.getHours(),
    now.getMinutes(),
  ).toISOString();
}

export default function NewDiaryPage() {
  return (
    <Suspense fallback={<main className="min-h-[100dvh] p-5 max-w-md mx-auto" />}>
      <NewDiaryContent />
    </Suspense>
  );
}

function NewDiaryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { mutate: createDiary, isPending } = useCreateDiary();
  const profile = useProfile();
  const cycleEnabled = profile.data?.cycleEnabled ?? true;
  const { data: menstrualCycles } = useCycles(profile.isSuccess && cycleEnabled);
  const selectedDate = searchParams.get("date");

  return (
    <main className="min-h-[100dvh] p-5 max-w-md mx-auto">
      <header className="pt-10 pb-6">
        <button
          type="button"
          onClick={() => router.back()}
          className="text-amber-600 text-sm mb-3 flex items-center gap-1"
        >
          ← 뒤로
        </button>
        <p className="text-xs font-medium text-amber-500 tracking-widest uppercase mb-1">
          New Record
        </p>
        <h1 className="text-3xl font-black text-amber-900">오늘 기록하기</h1>
      </header>

      <DiaryForm
        initialValue={selectedDate ? { bristolType: 4, color: "brown", hasPain: false, foods: [], recordedAt: dateAtCurrentTime(selectedDate) } : undefined}
        menstrualCycles={menstrualCycles}
        cycleEnabled={cycleEnabled}
        enableMenstrualDayAuto
        allowRecordedAtEdit
        isPending={isPending}
        submitLabel="💾 저장하기"
        onSubmit={(value) =>
          createDiary(value, { onSuccess: () => router.push("/diary") })
        }
      />
    </main>
  );
}
