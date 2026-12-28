const KOREA_TIME_ZONE = "Asia/Seoul";
const DAY_MS = 86_400_000;

const koreaDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: KOREA_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const koreaHourFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: KOREA_TIME_ZONE,
  hour: "numeric",
  hourCycle: "h23",
});

export {DAY_MS, KOREA_TIME_ZONE};

/** Date를 한국 시간(Asia/Seoul) 기준 YYYY-MM-DD 날짜 문자열로 바꾼다. */
export function koreaDate(date: Date): string {
  const parts = koreaDateFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Date를 한국 시간(Asia/Seoul) 기준 시(0~23)로 바꾼다. */
export function koreaHour(date: Date): number {
  return Number(koreaHourFormatter.format(date));
}

/** YYYY-MM-DD 달력 날짜에 일수를 더한다. */
export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** 두 YYYY-MM-DD 날짜 사이의 일수(to - from)를 정수로 돌려준다. */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );
}

/** 한국 시간 기준 해당 날짜의 시작 시각(00:00:00+09:00)을 돌려준다. */
export function koreaStartOfDay(date: string): Date {
  return new Date(`${date}T00:00:00+09:00`);
}
