/** 자동완성 후보를 숨길 수 있는 입력 종류. */
export type SuggestionScope = "food" | "exercise";

export const SUGGESTION_SCOPES = ["food", "exercise"] as const;

/** 사용자가 자동완성에서 숨긴 후보. 원문 그대로 돌려준다. */
export interface HiddenSuggestions {
  food: string[];
  exercise: string[];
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
