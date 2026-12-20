import assert from "node:assert/strict";
import test from "node:test";
import {
  filterHiddenSuggestions,
  gymNameSuggestions,
  matchSuggestions,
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

test("입력값을 포함하는 후보를 순서대로 고르고 숨긴 후보·입력값 그대로·중복은 뺀다", () => {
  const items = [
    "더클라임 신림점",
    "더클라임 신림점",
    "더클라임 강남점",
    "서울숲클라이밍 구로점",
    "더클라임",
  ];
  const hidden = toSuggestionKeySet([" 더클라임 강남점 "]);
  assert.deepEqual(
    matchSuggestions(items, " 더클라임 ", hidden),
    ["더클라임 신림점"],
  );
});

test("후보가 많으면 limit 개까지만 돌려주고 빈 입력에는 빈 목록을 돌려준다", () => {
  const items = ["암장 1", "암장 2", "암장 3", "암장 4", "암장 5", "암장 6"];
  assert.deepEqual(matchSuggestions(items, "암장", toSuggestionKeySet([])), [
    "암장 1",
    "암장 2",
    "암장 3",
    "암장 4",
    "암장 5",
  ]);
  assert.deepEqual(matchSuggestions(items, "   ", toSuggestionKeySet([])), []);
});

test("클라이밍 기록에서 암장 이름 후보만 최신순으로 뽑는다", () => {
  const sessions = [
    { kind: "climbing", gymName: "더클라임 신림점" },
    { kind: "strength", gymName: null },
    { kind: "climbing", gymName: "  서울숲클라이밍 구로점 " },
    { kind: "climbing", gymName: "" },
    { kind: "climbing", gymName: null },
    { kind: "climbing", gymName: "더클라임 신림점" },
    { kind: "running" },
  ];
  assert.deepEqual(gymNameSuggestions(sessions), [
    "더클라임 신림점",
    "서울숲클라이밍 구로점",
  ]);
});
