import assert from "node:assert/strict";
import test from "node:test";
import {
  filterHiddenSuggestions,
  suggestionKey,
  toSuggestionKeySet,
} from "../src/suggestions.ts";

test("숨김 비교 키는 앞뒤 공백과 대소문자만 무시한다", () => {
  assert.equal(suggestionKey("  Chicken Breast "), "chicken breast");
  assert.equal(suggestionKey("닭가슴살"), "닭가슴살");
  // 띄어쓰기는 다른 항목으로 본다.
  assert.equal(suggestionKey("닭 가슴살"), "닭 가슴살");
  assert.equal(suggestionKey("   "), "");
});

test("숨긴 후보만 목록에서 빠지고 나머지 순서는 유지된다", () => {
  const hidden = toSuggestionKeySet([" 라면 ", "CHICKEN"]);
  assert.deepEqual(
    filterHiddenSuggestions(["라면", "김밥", "chicken", "치킨"], hidden),
    ["김밥", "치킨"],
  );
});

test("숨김 목록이 비어 있으면 목록을 그대로 돌려준다", () => {
  const items = ["스쿼트", "벤치 프레스"];
  assert.deepEqual(filterHiddenSuggestions(items, toSuggestionKeySet([])), items);
});
