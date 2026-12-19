import type { CardioMachine, CardioRecord } from "../types/diary.types";

/** 유산소 기구 종류별 화면 표시 이름. 이 모듈은 node:test에서 바로 실행되므로
 * 값 상수를 여기 두고 화면·API가 함께 쓴다. */
export const CARDIO_MACHINE_LABELS: Record<CardioMachine, string> = {
  treadmill: "러닝머신",
  cycle: "사이클",
  elliptical: "일립티컬",
  stepper: "스텝밀",
};

/** 시간(분·초)을 초로 합친다. 비어 있는 항목은 0으로 본다. */
export function cardioSeconds(
  minutes?: number | null,
  seconds?: number | null,
): number {
  return Math.max(0, minutes ?? 0) * 60 + Math.max(0, seconds ?? 0);
}

/** 초를 "5분 30초" 같은 문구로 바꾼다. 0 이하면 빈 문자열을 돌려준다. */
export function formatCardioDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return "";
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes > 0 && seconds > 0) return `${minutes}분 ${seconds}초`;
  if (minutes > 0) return `${minutes}분`;
  return `${seconds}초`;
}

function formatPaceSeconds(secondsPerKm: number): string {
  const rounded = Math.round(secondsPerKm);
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  return `${minutes}'${String(seconds).padStart(2, "0")}"`;
}

/** 속도(km/h)로 1km 페이스(분/km)를 계산해 "6'40\"" 형식으로 돌려준다. */
export function paceFromSpeed(speedKmh?: number | null): string | null {
  if (!speedKmh || speedKmh <= 0) return null;
  return formatPaceSeconds(3600 / speedKmh);
}

/** 시간(분·초)과 거리(km)로 페이스(분/km)를 계산해 "5'30\"" 형식으로 돌려준다. */
export function paceFromTimeAndDistance(
  minutes?: number | null,
  seconds?: number | null,
  distanceKm?: number | null,
): string | null {
  const total = cardioSeconds(minutes, seconds);
  if (total <= 0 || !distanceKm || distanceKm <= 0) return null;
  return formatPaceSeconds(total / distanceKm);
}

/** 러닝머신 거리 제안값(km) = 속도(km/h) × 시간. 소수 둘째 자리까지 반올림한다. */
export function distanceFromSpeed(
  speedKmh?: number | null,
  minutes?: number | null,
  seconds?: number | null,
): number | null {
  const total = cardioSeconds(minutes, seconds);
  if (!speedKmh || speedKmh <= 0 || total <= 0) return null;
  return Math.round(((speedKmh * total) / 3600) * 100) / 100;
}

const formatCount = (value: number) => value.toLocaleString("ko-KR");

/** 유산소 기록 한 건을 한 줄 요약 문구로 바꾼다. 예: "스텝밀 · 레벨 12 · 5분 · 1,900개" */
export function cardioRecordSummary(record: CardioRecord): string {
  const duration = formatCardioDuration(
    cardioSeconds(record.durationMinutes, record.durationSeconds),
  );
  const parts: string[] = [];
  if (record.machine === "treadmill") {
    if (record.speedKmh != null) parts.push(`${record.speedKmh}km/h`);
    if (record.inclinePercent != null) parts.push(`경사 ${record.inclinePercent}%`);
    if (duration) parts.push(duration);
    if (record.distanceKm != null) parts.push(`${record.distanceKm}km`);
    const pace =
      paceFromTimeAndDistance(
        record.durationMinutes,
        record.durationSeconds,
        record.distanceKm,
      ) ?? paceFromSpeed(record.speedKmh);
    if (pace) parts.push(`페이스 ${pace}`);
  } else {
    if (record.level != null) parts.push(`레벨 ${record.level}`);
    if (duration) parts.push(duration);
    if (
      (record.machine === "cycle" || record.machine === "elliptical") &&
      record.distanceKm != null
    )
      parts.push(`${record.distanceKm}km`);
    if (record.machine === "cycle" && record.cadenceRpm != null)
      parts.push(`${record.cadenceRpm}rpm`);
    if (record.machine === "stepper" && record.steps != null)
      parts.push(`${formatCount(record.steps)}개`);
  }
  if (record.calories != null) parts.push(`${record.calories}kcal`);
  return [CARDIO_MACHINE_LABELS[record.machine], ...parts].join(" · ");
}
