/** 자동완성 후보를 숨길 수 있는 입력 종류. */
export type SuggestionScope = "food" | "exercise" | "gym";

export const SUGGESTION_SCOPES = ["food", "exercise", "gym"] as const;

/** 사용자가 자동완성에서 숨긴 후보. 원문 그대로 돌려준다. */
export interface HiddenSuggestions {
  food: string[];
  exercise: string[];
  gym: string[];
}

export interface HideSuggestionDto {
  scope: SuggestionScope;
  label: string;
}

/**
 * 숨김 여부를 비교할 때 쓰는 키.
 * 앞뒤 공백과 대소문자 차이만 없애고, 띄어쓰기나 글자는 그대로 둔다.
 */
export function suggestionKey(label: string): string {
  return label.trim().toLowerCase();
}

export function toSuggestionKeySet(labels: readonly string[]): Set<string> {
  return new Set(labels.map(suggestionKey));
}

/** 숨긴 후보를 목록에서 걸러낸다. 기존 기록은 그대로 두고 보이는 목록만 줄인다. */
export function filterHiddenSuggestions(
  items: readonly string[],
  hiddenKeys: ReadonlySet<string>,
): string[] {
  return items.filter((item) => !hiddenKeys.has(suggestionKey(item)));
}

/**
 * 지금 입력한 값과 맞는 자동완성 후보를 앞에서부터 고른다.
 * 숨긴 후보와 지금 입력한 값 그대로는 빼고, 같은 후보는 한 번만 보여 준다.
 */
export function matchSuggestions(
  items: readonly string[],
  query: string,
  hiddenKeys: ReadonlySet<string>,
  limit = 5,
): string[] {
  const normalized = suggestionKey(query);
  if (!normalized) return [];
  const trimmed = query.trim();
  return [...new Set(items)]
    .filter((item) => !hiddenKeys.has(suggestionKey(item)))
    .filter((item) => item.toLowerCase().includes(normalized))
    .filter((item) => item.trim() !== trimmed)
    .slice(0, limit);
}

/**
 * 이전 운동 기록에서 클라이밍 암장 이름 자동완성 후보를 꺼낸다.
 * 기록 순서(최신순)를 그대로 따르고, 빈 값과 중복은 뺀다.
 */
export function gymNameSuggestions(
  sessions: readonly { kind: string; gymName?: string | null }[],
): string[] {
  return [
    ...new Set(
      sessions
        .filter((session) => session.kind === "climbing")
        .map((session) => session.gymName?.trim() ?? "")
        .filter(Boolean),
    ),
  ];
}
