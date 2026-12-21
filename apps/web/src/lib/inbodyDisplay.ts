import type {InBodyMetric} from "@poo-diary/shared";

export const INBODY_PRIMARY_METRICS = [
  {key: "weightKg", label: "체중", unit: "kg"},
  {key: "skeletalMuscleKg", label: "골격근량", unit: "kg"},
  {key: "bodyFatKg", label: "체지방량", unit: "kg"},
  {key: "bodyFatPercent", label: "체지방률", unit: "%"},
] as const satisfies readonly {
  key: InBodyMetric;
  label: string;
  unit: string;
}[];

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function inBodyDay(value: string | Date) {
  return dayFormatter.format(new Date(value));
}

export function inBodyTime(value: string | Date) {
  return timeFormatter.format(new Date(value));
}

export function inBodyValue(value: number | null, unit: string) {
  return value === null ? "—" : `${value}${unit}`;
}
