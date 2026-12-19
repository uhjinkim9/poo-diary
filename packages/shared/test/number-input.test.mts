import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeDecimalInput,
  normalizeIntegerInput,
} from "../src/number-input.ts";

test("정수 입력에서 선행 0을 제거한다", () => {
  assert.equal(normalizeIntegerInput(""), "");
  assert.equal(normalizeIntegerInput("0"), "0");
  assert.equal(normalizeIntegerInput("00"), "0");
  assert.equal(normalizeIntegerInput("000"), "0");
  assert.equal(normalizeIntegerInput("08"), "8");
  assert.equal(normalizeIntegerInput("005"), "5");
  assert.equal(normalizeIntegerInput("0" + "8"), "8");
  assert.equal(normalizeIntegerInput("0008"), "8");
  assert.equal(normalizeIntegerInput("12"), "12");
});

test("정수 입력에서 숫자 외 문자와 최대 자릿수를 정리한다", () => {
  assert.equal(normalizeIntegerInput("1a2"), "12");
  assert.equal(normalizeIntegerInput("10회"), "10");
  assert.equal(normalizeIntegerInput("1234"), "123");
  assert.equal(normalizeIntegerInput("1234", 2), "12");
  assert.equal(normalizeIntegerInput("999"), "999");
});

test("소수 입력에서 선행 0과 중복 소수점을 정리한다", () => {
  assert.equal(normalizeDecimalInput(""), "");
  assert.equal(normalizeDecimalInput("0"), "0");
  assert.equal(normalizeDecimalInput("00"), "0");
  assert.equal(normalizeDecimalInput("08"), "8");
  assert.equal(normalizeDecimalInput("008"), "8");
  assert.equal(normalizeDecimalInput("012.5"), "12.5");
  assert.equal(normalizeDecimalInput("00.5"), "0.5");
  assert.equal(normalizeDecimalInput("0.5"), "0.5");
  assert.equal(normalizeDecimalInput("0."), "0.");
  assert.equal(normalizeDecimalInput("."), "0.");
  assert.equal(normalizeDecimalInput("12..5"), "12.5");
  assert.equal(normalizeDecimalInput("12.345"), "12.34");
  assert.equal(normalizeDecimalInput("12.50"), "12.50");
  assert.equal(normalizeDecimalInput("1a2.5kg"), "12.5");
});
