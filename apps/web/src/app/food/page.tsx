"use client";
import {useRouter, useSearchParams} from "next/navigation";
import {Suspense, useMemo, useState} from "react";
import {
  useCreateFood,
  useFoodEntries,
  useFoodSuggestions,
} from "@/hooks/useFood";
import {useSuggestionHides} from "@/hooks/useSuggestions";
import {SuggestionList, SuggestionUndo} from "@/components/ui/SuggestionList";
import {
  FOOD_TAG_META,
  filterHiddenSuggestions,
  type FoodTag,
} from "@poo-diary/shared";

const localDateTime = (date?: string) => {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const todayWithCurrentTime = new Date(now.getTime() - offset * 60_000)
    .toISOString()
    .slice(0, 16);
  return date
    ? `${date}T${todayWithCurrentTime.slice(11)}`
    : todayWithCurrentTime;
};

export default function FoodPage() {
  return (
    <Suspense
      fallback={<main className="min-h-[100dvh] max-w-md mx-auto p-5 pb-28" />}
    >
      <FoodContent />
    </Suspense>
  );
}

function FoodContent() {
  const router = useRouter();
  const selectedDate = useSearchParams().get("date") ?? undefined;
  const [menu, setMenu] = useState("");
  const [tags, setTags] = useState<FoodTag[]>([]);
  const [recordedAt, setRecordedAt] = useState(() =>
    localDateTime(selectedDate),
  );
  const [focused, setFocused] = useState(false);
  const {data: entries = []} = useFoodEntries();
  const {data: suggestions = []} = useFoodSuggestions(menu);
  const create = useCreateFood();
  const {hiddenKeys, hide, restore, lastHidden} = useSuggestionHides("food");
  const visibleSuggestions = useMemo(
    () =>
      focused && menu.trim().length >= 2
        ? filterHiddenSuggestions(
            suggestions.filter((item) => item !== menu.trim()),
            hiddenKeys,
          )
        : [],
    [focused, menu, suggestions, hiddenKeys],
  );
  const toggleTag = (tag: FoodTag) =>
    setTags((current) =>
      current.includes(tag)
        ? current.filter((item) => item !== tag)
        : [...current, tag],
    );
  const save = () => {
    if (!menu.trim()) return;
    create.mutate(
      {menu: menu.trim(), tags, recordedAt: new Date(recordedAt).toISOString()},
      {onSuccess: () => router.push("/diary")},
    );
  };
  const recentRows = Array.from(
    entries.reduce((map, entry) => {
      const row = map.get(entry.recordedAt) ?? {
        recordedAt: entry.recordedAt,
        tags: new Set<FoodTag>(),
        menus: new Set<string>(),
      };
      for (const tag of entry.tags ?? []) row.tags.add(tag);
      if (entry.menu !== "기존 식단 태그") row.menus.add(entry.menu);
      map.set(entry.recordedAt, row);
      return map;
    }, new Map<string, {recordedAt: string; tags: Set<FoodTag>; menus: Set<string>}>()),
  )
    .map(([, row]) => row)
    .filter((row) => row.menus.size > 0)
    .slice(0, 20);
  return (
    <main className="min-h-[100dvh] max-w-md mx-auto p-5 pb-28">
      <header className="pt-10 pb-6">
        <p className="mt-4 text-xs font-bold tracking-widest text-teal-700">
          FOOD LOG
        </p>
        <h1 className="mt-1 text-3xl font-black text-amber-900">식단 기록</h1>
      </header>
      <section className="card p-5">
        <label className="text-sm font-bold text-amber-900">
          무엇을 먹었나요?
        </label>
        <div className="relative mt-2">
          <input
            value={menu}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            onChange={(event) => setMenu(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") save();
            }}
            placeholder="예: 라면, 닭가슴살"
            className="w-full rounded-2xl border border-amber-100 bg-gray-50 px-4 py-3 text-sm text-amber-900 outline-none transition-colors placeholder:text-gray-300 focus:border-amber-400"
          />
          <SuggestionList
            items={visibleSuggestions}
            onSelect={(item) => {
              setMenu(item);
              setFocused(false);
            }}
            onHide={hide}
            className="rounded-xl"
            itemClassName="text-gray-700"
          />
        </div>
        <SuggestionUndo
          label={lastHidden}
          onRestore={() => lastHidden && restore(lastHidden)}
        />
        <p className="mt-2 text-[11px] text-gray-400">
          쉼표(,)로 여러 메뉴를 입력하면 각각 따로 저장돼요.
        </p>
        <label className="mt-5 block text-sm font-bold text-amber-900">
          먹은 시각
        </label>
        <input
          type="datetime-local"
          value={recordedAt}
          onChange={(event) => setRecordedAt(event.target.value)}
          className="mt-2 w-full rounded-2xl border border-amber-100 bg-gray-50 px-4 py-3 text-sm text-amber-900 outline-none focus:border-amber-400"
        />
        <div className="mt-5">
          <h2 className="text-sm font-bold text-amber-900">
            식단 분류 <span className="font-normal text-gray-400">(선택)</span>
          </h2>
          <p className="mt-1 text-[11px] text-gray-400">
            배변 상태와의 관계를 알아볼 수 있어요. 여러 개 고를 수 있어요.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(
              Object.entries(FOOD_TAG_META) as [
                FoodTag,
                {label: string; emoji: string},
              ][]
            ).map(([tag, meta]) => {
              const selected = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleTag(tag)}
                  className={`rounded-2xl border-2 px-3 py-3 text-left text-xs font-semibold transition-all ${selected ? "border-teal-500 bg-teal-50 text-teal-800" : "border-gray-200 bg-gray-50 text-gray-500"}`}
                >
                  <span className="mr-1.5">{meta.emoji}</span>
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          disabled={!menu.trim() || create.isPending}
          onClick={save}
          className="btn-primary mt-5 w-full py-3 text-sm disabled:opacity-50"
        >
          {create.isPending ? "저장 중..." : "식단 기록 저장"}
        </button>
        <p className="mt-3 text-[11px] text-gray-400">
          앞 두 글자부터 이전에 입력한 식단을 자동으로 추천해요. 목록 오른쪽 ×
          로 추천에서 지울 수 있어요.
        </p>
      </section>
      <section className="mt-4">
        <h2 className="mb-3 text-sm font-black text-amber-900">
          최근 식단 기록
        </h2>
        {entries.length === 0 ? (
          <p className="card p-4 text-xs text-gray-500">
            아직 식단 기록이 없어요.
          </p>
        ) : (
          <ul className="space-y-2">
            {recentRows.map((row) => (
              <li
                key={row.recordedAt}
                className="card flex items-center gap-3 p-3"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-teal-50">
                  🍽️
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-teal-950">
                    {[
                      [...row.tags]
                        .map((tag) => FOOD_TAG_META[tag].label)
                        .join(", "),
                      [...row.menus].join(", "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    {new Date(row.recordedAt).toLocaleString("ko-KR", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
