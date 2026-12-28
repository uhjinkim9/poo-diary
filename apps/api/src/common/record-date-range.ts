import {BadRequestException} from "@nestjs/common";
import type {RecordDateRange} from "@poo-diary/shared";
import {And, LessThan, LessThanOrEqual, MoreThanOrEqual} from "typeorm";
import {addDays, koreaStartOfDay} from "./korea-date";

function parseDate(value: unknown, parameter: string): string | undefined {
  if (value === undefined) return undefined;
  if (
    typeof value !== "string" ||
    !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value) ||
    new Date(`${value}T00:00:00Z`).toJSON() !== `${value}T00:00:00.000Z`
  ) {
    throw new BadRequestException(`${parameter}은 YYYY-MM-DD 형식의 실제 날짜여야 합니다.`);
  }
  return value;
}

export function parseRecordDateRange(fromValue: unknown, toValue: unknown): RecordDateRange {
  const from = parseDate(fromValue, "from");
  const to = parseDate(toValue, "to");
  if (from && to && from > to) {
    throw new BadRequestException("from은 to보다 늦을 수 없습니다.");
  }
  return {from, to};
}

export function recordedAtRange({from, to}: RecordDateRange) {
  const lower = from && MoreThanOrEqual(koreaStartOfDay(from));
  const upper = to && LessThan(koreaStartOfDay(addDays(to, 1)));
  return lower && upper ? And(lower, upper) : lower || upper || undefined;
}

export function workoutDateRange({from, to}: RecordDateRange) {
  const lower = from && MoreThanOrEqual(from);
  const upper = to && LessThanOrEqual(to);
  return lower && upper ? And(lower, upper) : lower || upper || undefined;
}
