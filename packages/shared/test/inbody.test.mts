import assert from "node:assert/strict";
import test from "node:test";
import { INBODY_CSV_HEADERS, parseInBodyCsv, parseInBodyKstTimestamp } from "../src/inbody.ts";

test("maps reordered Korean headers, BOM, quoted cells, and all measurement units", () => {
  const metrics = Object.entries(INBODY_CSV_HEADERS);
  const header = ["측정장비", ...metrics.map(([, header]) => '"' + header + '"'), "날짜"].join(",");
  const row = ['"InBody 270, ""측정실"""', ...metrics.map((_, index) => String(index + 0.5)), "20261209050102"].join(",");
  const result = parseInBodyCsv("\uFEFF" + header + "\r\n" + row + "\r\n");
  assert.deepEqual(result, {
    records: [{
      measuredAt: "2026-12-08T20:01:02.000Z",
      device: 'InBody 270, "측정실"',
      ...Object.fromEntries(metrics.map(([key], index) => [key, index + 0.5])),
    }],
    errors: [],
  });
});

test("converts blank, dash and absent fields to null without losing zero", () => {
  const { records, errors } = parseInBodyCsv(
    "날짜,측정장비,체중(kg),골격근량(kg),체지방량(kg),체지방률(%)\n20240229000000,-,  ,-,0,\n",
  );
  assert.deepEqual(errors, []);
  assert.equal(records[0].device, null);
  assert.equal(records[0].weightKg, null);
  assert.equal(records[0].skeletalMuscleKg, null);
  assert.equal(records[0].bodyFatKg, 0);
  assert.equal(records[0].bodyFatPercent, null);
  assert.equal(records[0].bmi, null);
});

test("handles quoted multiline cells and reports invalid dates, numbers and row widths", () => {
  const { records, errors } = parseInBodyCsv([
    "날짜,측정장비,체중(kg)",
    '20240229000000,"InBody\n270",70',
    "20230229000000,270,70",
    "20240229000000,270,70kg",
    "20240229000000,270",
  ].join("\n"));
  assert.equal(records[0].device, "InBody\n270");
  assert.deepEqual(errors.map(({ row }) => row), [3, 4, 5]);
  assert.equal(parseInBodyKstTimestamp("20240229240000"), null);
  assert.equal(parseInBodyKstTimestamp("20240229235960"), null);
});

test("rejects unrelated headers and malformed quotation", () => {
  assert.throws(() => parseInBodyCsv("date,weight\n20261209000000,70"), /헤더/);
  assert.throws(() => parseInBodyCsv('날짜,체중(kg)\n20261209000000,"70'), /따옴표/);
});
