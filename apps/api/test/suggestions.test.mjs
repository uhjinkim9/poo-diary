import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { validate } from "class-validator";
import { SuggestionsService } from "../dist-test/apps/api/src/suggestions/suggestions.service.js";
import { HideSuggestionDto } from "../dist-test/apps/api/src/suggestions/dto/hide-suggestion.dto.js";

const row = (scope, label) => ({
  scope,
  label,
  labelKey: label.trim().toLowerCase(),
});

test("숨긴 자동완성 후보를 식단·운동·암장 종류별로 나눠 돌려준다", async () => {
  const rows = [
    row("food", "라면"),
    row("exercise", "스쿼트"),
    row("gym", "더클라임 신림점"),
    row("gym", "서울숲클라이밍 구로점"),
  ];
  const repository = {
    find: async ({ where }) =>
      rows.filter((item) => !where.scope || item.scope === where.scope),
  };
  const service = new SuggestionsService(repository);
  const principal = { kind: "mercury", mercuryUserId: "user-1" };

  assert.deepEqual(await service.hidden(principal), {
    food: ["라면"],
    exercise: ["스쿼트"],
    gym: ["더클라임 신림점", "서울숲클라이밍 구로점"],
  });
  assert.deepEqual([...(await service.hiddenKeys(principal, "gym"))], [
    "더클라임 신림점",
    "서울숲클라이밍 구로점",
  ]);
});

test("숨김 요청은 food·exercise·gym 범위를 받고 다른 범위는 거부한다", async () => {
  const allowed = new HideSuggestionDto();
  allowed.scope = "gym";
  allowed.label = "더클라임 신림점";
  assert.deepEqual(await validate(allowed), []);

  const invalid = new HideSuggestionDto();
  invalid.scope = "unknown";
  invalid.label = "더클라임 신림점";
  assert.equal((await validate(invalid)).length, 1);
});
