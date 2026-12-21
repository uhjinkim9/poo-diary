import assert from "node:assert/strict";
import test from "node:test";
import {getDailyAdvicePeriod} from "../src/daily-advice.ts";

test("the advice date changes at 08:00 KST and not at midnight", () => {
  for (const timestamp of ["2026-12-31T23:59:59+09:00", "2027-01-01T07:59:59.999+09:00"]) {
    assert.deepEqual(getDailyAdvicePeriod(new Date(timestamp)), {
      adviceDate: "2026-12-31",
      resetsAt: Date.parse("2027-01-01T08:00:00+09:00"),
    });
  }
  assert.deepEqual(getDailyAdvicePeriod(new Date("2027-01-01T08:00:00+09:00")), {
    adviceDate: "2027-01-01",
    resetsAt: Date.parse("2027-01-02T08:00:00+09:00"),
  });
});
