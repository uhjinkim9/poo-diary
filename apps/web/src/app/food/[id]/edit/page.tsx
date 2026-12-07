"use client";

import { FOOD_TAG_META, type FoodTag } from "@poo-diary/shared";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useDeleteFoodGroup, useFoodGroup, useUpdateFoodGroup } from "@/hooks/useFood";

function toLocalDateTime(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function EditFoodPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnPath = searchParams.get("from") === "diary" ? "/diary" : "/";
  const { data: group, isLoading, isError } = useFoodGroup(params.id);
  const update = useUpdateFoodGroup(params.id);
  const remove = useDeleteFoodGroup();
  const [menus, setMenus] = useState<string[]>([]);
  const [newMenu, setNewMenu] = useState("");
  const [tags, setTags] = useState<FoodTag[]>([]);
  const [recordedAt, setRecordedAt] = useState("");

  useEffect(() => {
    if (!group) return;
    setMenus(group.menus);
    setTags(group.tags ?? []);
    setRecordedAt(toLocalDateTime(group.recordedAt));
  }, [group]);

  if (isLoading) return <main className="min-h-[100dvh] p-5 pt-20 text-center text-sm text-amber-600">식단 기록을 불러오는 중...</main>;
  if (isError || !group) return <main className="min-h-[100dvh] p-5 pt-20 text-center text-sm text-red-500">식단 기록을 불러오지 못했어요.</main>;

  const addMenus = () => {
    const additions = [...new Set(newMenu.split(/[,，]/).map((menu) => menu.trim()).filter(Boolean))];
    if (!additions.length) return;
    setMenus((current) => [...new Set([...current, ...additions])]);
    setNewMenu("");
  };
  const toggleTag = (tag: FoodTag) => setTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]);
  const save = () => { if (!menus.length || !recordedAt) return; update.mutate({ menus, tags, recordedAt: new Date(recordedAt).toISOString() }, { onSuccess: () => router.push("/diary") }); };
  const deleteGroup = () => { if (window.confirm("이 식사에 포함된 메뉴를 모두 삭제할까요?")) remove.mutate(params.id, { onSuccess: () => router.replace("/diary") }); };

  return <main className="min-h-[100dvh] max-w-md mx-auto p-5 pb-28"><header className="pt-10 pb-6"><button type="button" onClick={() => router.replace(returnPath)} className="text-sm text-amber-600">← 뒤로</button><p className="mt-4 text-xs font-bold tracking-widest text-teal-700">EDIT FOOD LOG</p><h1 className="mt-1 text-3xl font-black text-amber-900">식단 기록 수정</h1></header><section className="card p-5"><label className="text-sm font-bold text-amber-900">먹은 메뉴</label><p className="mt-1 text-[11px] text-gray-400">메뉴는 따로 저장되고, 시각과 식단 분류는 이 식사 전체에 적용돼요.</p><div className="mt-3 flex flex-wrap gap-2">{menus.map((menu) => <span key={menu} className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-950">{menu}<button type="button" aria-label={`${menu} 삭제`} onClick={() => setMenus((current) => current.filter((item) => item !== menu))} className="ml-1 text-base leading-none text-rose-500">×</button></span>)}</div><div className="mt-3 flex gap-2"><input value={newMenu} onChange={(event) => setNewMenu(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addMenus(); } }} placeholder="메뉴 추가 (쉼표로 여러 개)" className="min-w-0 flex-1 rounded-2xl border border-amber-100 bg-gray-50 px-4 py-3 text-sm text-amber-900 outline-none focus:border-amber-400" /><button type="button" onClick={addMenus} className="shrink-0 rounded-xl border border-teal-200 px-3 text-sm font-bold text-teal-700">추가</button></div><label className="mt-5 block text-sm font-bold text-amber-900">먹은 시각</label><input type="datetime-local" value={recordedAt} onChange={(event) => setRecordedAt(event.target.value)} className="mt-2 w-full rounded-2xl border border-amber-100 bg-gray-50 px-4 py-3 text-sm text-amber-900 outline-none focus:border-amber-400" /><div className="mt-5"><h2 className="text-sm font-bold text-amber-900">식단 분류 <span className="font-normal text-gray-400">(선택)</span></h2><div className="mt-3 grid grid-cols-2 gap-2">{(Object.entries(FOOD_TAG_META) as [FoodTag, { label: string; emoji: string }][]).map(([tag, meta]) => { const selected = tags.includes(tag); return <button key={tag} type="button" onClick={() => toggleTag(tag)} className={`rounded-2xl border-2 px-3 py-3 text-left text-xs font-semibold ${selected ? "border-teal-500 bg-teal-50 text-teal-800" : "border-gray-200 bg-gray-50 text-gray-500"}`}><span className="mr-1.5">{meta.emoji}</span>{meta.label}</button>; })}</div></div><button type="button" disabled={!menus.length || !recordedAt || update.isPending} onClick={save} className="btn-primary mt-5 w-full py-3 text-sm disabled:opacity-50">{update.isPending ? "수정 중..." : "식사 전체 수정 저장"}</button><button type="button" disabled={remove.isPending} onClick={deleteGroup} className="mt-3 w-full py-3 text-sm font-semibold text-rose-500 disabled:opacity-50">{remove.isPending ? "삭제 중..." : "이 식사 전체 삭제"}</button></section></main>;
}
