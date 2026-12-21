import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  suggestionKey,
  toSuggestionKeySet,
  type HiddenSuggestions,
  type SuggestionScope,
} from "@poo-diary/shared";
import { suggestionApi } from "@/lib/suggestionApi";

export const SUGGESTION_KEY = ["suggestions"] as const;
const EMPTY: HiddenSuggestions = { food: [], exercise: [], gym: [] };

export function useHiddenSuggestions() {
  return useQuery({
    queryKey: SUGGESTION_KEY,
    queryFn: suggestionApi.hidden,
    placeholderData: EMPTY,
    staleTime: 60_000,
  });
}

/**
 * 자동완성 후보 숨김/되돌리기.
 * 기존 식단·운동 기록은 건드리지 않고, 숨긴 항목만 자동완성 목록에서 뺀다.
 */
export function useSuggestionHides(scope: SuggestionScope) {
  const client = useQueryClient();
  const { data: hidden = EMPTY } = useHiddenSuggestions();
  const [lastHidden, setLastHidden] = useState<string | null>(null);

  // 서버 목록과, 숨김에 따라 달라지는 자동완성 목록을 함께 새로 받는다.
  const sync = () => {
    client.invalidateQueries({ queryKey: SUGGESTION_KEY });
    if (scope === "food")
      client.invalidateQueries({ queryKey: ["food", "suggestions"] });
  };

  const hide = useMutation({
    mutationFn: (label: string) => suggestionApi.hide(scope, label),
    // 누르는 즉시 목록에서 사라지게 하고, 실패하면 원래대로 돌린다.
    onMutate: async (label) => {
      await client.cancelQueries({ queryKey: SUGGESTION_KEY });
      const previous = client.getQueryData<HiddenSuggestions>(SUGGESTION_KEY);
      client.setQueryData<HiddenSuggestions>(SUGGESTION_KEY, (current = EMPTY) => ({
        ...current,
        [scope]: [...(current[scope] ?? []), label],
      }));
      setLastHidden(label);
      return { previous };
    },
    onError: (_error, _label, context) => {
      setLastHidden(null);
      if (context?.previous)
        client.setQueryData(SUGGESTION_KEY, context.previous);
      else client.invalidateQueries({ queryKey: SUGGESTION_KEY });
    },
    onSettled: sync,
  });

  const restore = useMutation({
    mutationFn: (label: string) => suggestionApi.restore(scope, label),
    onMutate: async (label) => {
      await client.cancelQueries({ queryKey: SUGGESTION_KEY });
      const previous = client.getQueryData<HiddenSuggestions>(SUGGESTION_KEY);
      const key = suggestionKey(label);
      client.setQueryData<HiddenSuggestions>(SUGGESTION_KEY, (current = EMPTY) => ({
        ...current,
        [scope]: (current[scope] ?? []).filter(
          (item) => suggestionKey(item) !== key,
        ),
      }));
      return { previous };
    },
    onError: (_error, _label, context) => {
      if (context?.previous)
        client.setQueryData(SUGGESTION_KEY, context.previous);
      else client.invalidateQueries({ queryKey: SUGGESTION_KEY });
    },
    onSuccess: () => setLastHidden(null),
    onSettled: sync,
  });

  // 숨김 여부를 서버와 같은 규칙(앞뒤 공백·대소문자 무시)으로 비교한다.
  const hiddenKeys = useMemo(
    () => toSuggestionKeySet(hidden[scope] ?? []),
    [hidden, scope],
  );

  return { hiddenKeys, hide: hide.mutate, restore: restore.mutate, lastHidden };
}
