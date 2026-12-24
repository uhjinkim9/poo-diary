import {DailyAdviceCard} from "@/components/analysis/DailyAdviceCard";
import {AdviceQuestions} from "@/components/analysis/AdviceQuestions";

export default function DailyAdvicePage() {
  return (
    <main className="mx-auto min-h-[100dvh] max-w-md p-5">
      <header className="pb-5 pt-10">
        <p className="mb-1 text-xs font-medium uppercase tracking-widest text-amber-500">
          Daily Advice
        </p>
        <h1 className="text-3xl font-black text-amber-900">오늘의 AI 팁</h1>
      </header>
      <DailyAdviceCard standalone />
      <AdviceQuestions />
    </main>
  );
}
