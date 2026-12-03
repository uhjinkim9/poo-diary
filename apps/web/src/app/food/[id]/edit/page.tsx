"use client";

import { FOOD_TAG_META, type FoodTag } from "@poo-diary/shared";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useDeleteFood, useFoodEntry, useUpdateFood } from "@/hooks/useFood";

function toLocalDateTime(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function EditFoodPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnPath = searchParams.get("from") === "diary" ? "/diary" : "/";
  const { data: entry, isLoading, isError } = useFoodEntry(params.id);
  const update = useUpdateFood(params.id);
  const remove = useDeleteFood();
  const [menu, setMenu] = useState("");
  const [tags, setTags] = useState<FoodTag[]>([]);
  const [recordedAt, setRecordedAt] = useState("");

  useEffect(() => {
    if (!entry) return;
    setMenu(entry.menu);
    setTags(entry.tags ?? []);
    setRecordedAt(toLocalDateTime(entry.recordedAt));
  }, [entry]);

  if (isLoading) return <main className="min-h-[100dvh] p-5 pt-20 text-center text-sm text-amber-600">식단 기록을 불러오는 중...</main>;
  if (isError || !entry) return <main className="min-h-[100dvh] p-5 pt-20 text-center text-sm text-red-500">식단 기록을 불러오지 못했어요.</main>;

  const toggleTag = (tag: FoodTag) => setTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]);
  const save = () => { if (!menu.trim() || !recordedAt) return; update.mutate({ menu: menu.trim(), tags, recordedAt: new Date(recordedAt).toISOString() }, { onSuccess: () => router.push("/diary") }); };
  const deleteEntry = () => { if (window.confirm("이 식단 기록을 삭제할까요?")) remove.mutate(entry.id, { onSuccess: () => router.replace("/diary") }); };

  return <main className="min-h-[100dvh] max-w-md mx-auto p-5 pb-28"><header className="pt-10 pb-6"><button type="button" onClick={() => router.replace(returnPath)} className="text-sm text-amber-600">← 뒤로</button><p className="mt-4 text-xs font-bold tracking-widest text-teal-700">EDIT FOOD LOG</p><h1 className="mt-1 text-3xl font-black text-amber-900">식단 기록 수정</h1></header><section className="card p-5"><label className="text-sm font-bold text-amber-900">무엇을 먹었나요?</label><input value={menu} onChange={(event) => setMenu(event.target.value)} className="mt-2 w-full rounded-2xl border border-amber-100 bg-gray-50 px-4 py-3 text-sm text-amber-900 outline-none focus:border-amber-400" /><label className="mt-5 block text-sm font-bold text-amber-900">먹은 시각</label><input type="datetime-local" value={recordedAt} onChange={(event) => setRecordedAt(event.target.value)} className="mt-2 w-full rounded-2xl border border-amber-100 bg-gray-50 px-4 py-3 text-sm text-amber-900 outline-none focus:border-amber-400" /><div className="mt-5"><h2 className="text-sm font-bold text-amber-900">식단 분류 <span className="font-normal text-gray-400">(선택)</span></h2><div className="mt-3 grid grid-cols-2 gap-2">{(Object.entries(FOOD_TAG_META) as [FoodTag, { label: string; emoji: string }][]).map(([tag, meta]) => { const selected = tags.includes(tag); return <button key={tag} type="button" onClick={() => toggleTag(tag)} className={`rounded-2xl border-2 px-3 py-3 text-left text-xs font-semibold ${selected ? "border-teal-500 bg-teal-50 text-teal-800" : "border-gray-200 bg-gray-50 text-gray-500"}`}><span className="mr-1.5">{meta.emoji}</span>{meta.label}</button>; })}</div></div><button type="button" disabled={!menu.trim() || !recordedAt || update.isPending} onClick={save} className="btn-primary mt-5 w-full py-3 text-sm disabled:opacity-50">{update.isPending ? "저장 중..." : "수정 저장"}</button><button type="button" disabled={remove.isPending} onClick={deleteEntry} className="mt-3 w-full py-3 text-sm font-semibold text-rose-500 disabled:opacity-50">{remove.isPending ? "삭제 중..." : "이 식단 기록 삭제"}</button></section></main>;
}
