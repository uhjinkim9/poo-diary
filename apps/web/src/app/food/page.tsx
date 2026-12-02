import Link from "next/link";

export default function FoodPage() {
  return (
    <main className="min-h-[100dvh] max-w-md mx-auto p-5 pb-28">
      <header className="pt-10 pb-6">
        <Link href="/diary" className="text-sm text-amber-600">← 기록으로</Link>
        <p className="mt-4 text-xs font-bold tracking-widest text-emerald-600">FOOD LOG</p>
        <h1 className="mt-1 text-3xl font-black text-amber-900">식단 기록</h1>
      </header>
      <section className="card border border-emerald-100 bg-gradient-to-br from-emerald-50 to-amber-50 p-6 text-center">
        <span className="text-5xl">🍽️</span>
        <h2 className="mt-4 text-xl font-black text-emerald-900">식단 기록을 구성 중이에요</h2>
        <p className="mt-3 text-sm leading-6 text-gray-600">식사와 운동을 한날의 기록에서 자연스럽게 함께 볼 수 있도록 준비하고 있어요.</p>
        <Link href="/diary" className="btn-primary mt-6 inline-block px-5 py-3 text-sm">기록 목록 보기</Link>
      </section>
    </main>
  );
}
