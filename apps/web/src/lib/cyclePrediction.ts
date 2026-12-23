const DAY = 86_400_000;

/** 화면 표시용으로 최소한의 필드만 요구한다. */
export interface CycleRecord {
  startedAt: string;
  endedAt: string | null;
}

export interface FertilityPrediction {
  nextPeriod: string;
  ovulation: string;
  fertileDates: string[];
}

export interface CycleSummary {
  ordered: CycleRecord[];
  average: number | null;
  averagePeriod: number;
  intervalCount: number;
}

export interface BowelPhase {
  title: string;
  text: string;
}

export interface CycleOutlook {
  predictions: FertilityPrediction[];
  nextPeriod: string | null;
  daysUntilNextPeriod: number | null;
  nextPeriodLabel: string;
  upcomingFertility: FertilityPrediction[];
  nextFertility: FertilityPrediction | null;
}

const utc = (value: string) => new Date(`${value}T00:00:00Z`);

export const between = (from: string, to: string) =>
  Math.round((utc(to).getTime() - utc(from).getTime()) / DAY);

export const addDays = (value: string, days: number) => {
  const date = utc(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export function summarizeCycles(cycles: CycleRecord[]): CycleSummary {
  const ordered = [...cycles].sort((a, b) =>
    a.startedAt.localeCompare(b.startedAt),
  );
  const intervals = ordered
    .slice(1)
    .map((item, index) => between(ordered[index].startedAt, item.startedAt))
    .filter((days) => days > 0 && days <= 90)
    .slice(-6);
  const average = intervals.length
    ? Math.round(
        intervals.reduce((sum, days) => sum + days, 0) / intervals.length,
      )
    : null;
  const periodDays = ordered
    .filter((item) => item.endedAt)
    .map((item) => between(item.startedAt, item.endedAt!) + 1)
    .filter((days) => days > 0 && days <= 14);
  return {
    ordered,
    average,
    averagePeriod: periodDays.length
      ? Math.round(
          periodDays.reduce((sum, days) => sum + days, 0) / periodDays.length,
        )
      : 5,
    intervalCount: intervals.length,
  };
}

/** 평균 주기를 기준으로 한 참고용 예측이다. */
export function calculateFertilityPredictions(
  cycles: CycleRecord[],
): FertilityPrediction[] {
  const {ordered, average} = summarizeCycles(cycles);
  const latest = ordered.at(-1);
  if (!latest || !average) return [];
  return Array.from({length: 12}, (_, index) => {
    const nextPeriod = addDays(latest.startedAt, average * (index + 1));
    const ovulation = addDays(nextPeriod, -14);
    return {
      nextPeriod,
      ovulation,
      fertileDates: Array.from({length: 6}, (_, day) =>
        addDays(ovulation, day - 5),
      ),
    };
  });
}

/**
 * 다음 월경 예정일과 다가오는 가임기·배란일을 서로 다른 기준으로 고른다.
 * - 다음 월경 예정일은 가장 최근 기록 기준 바로 다음 예정일(predictions[0])을 그대로
 *   사용한다. 이미 지났다면 음수 일수로 남겨 "예정일 지남"을 표시한다.
 * - 가임기·배란일은 가임기 마지막 날(배란일)이 오늘 이후인 예측 중 가장 가까운 것을 쓴다.
 */
export function getCycleOutlook(
  cycles: CycleRecord[],
  today: string,
): CycleOutlook {
  const predictions = calculateFertilityPredictions(cycles);
  const nextPeriod = predictions[0]?.nextPeriod ?? null;
  const daysUntilNextPeriod = nextPeriod
    ? between(today, nextPeriod)
    : null;
  const nextPeriodLabel =
    daysUntilNextPeriod === null
      ? "기록 중"
      : daysUntilNextPeriod === 0
        ? "오늘 예정"
        : daysUntilNextPeriod > 0
          ? `${daysUntilNextPeriod}일 전`
          : "예정일 지남";
  const upcomingFertility = predictions
    .filter((prediction) => prediction.fertileDates.at(-1)! >= today)
    .slice(0, 2);
  return {
    predictions,
    nextPeriod,
    daysUntilNextPeriod,
    nextPeriodLabel,
    upcomingFertility,
    nextFertility: upcomingFertility[0] ?? null,
  };
}

export function bowelPhase(
  cycles: CycleRecord[],
  today: string,
): BowelPhase | null {
  const {ordered, average} = summarizeCycles(cycles);
  const latest = ordered.at(-1);
  if (!latest) return null;
  if (today < latest.startedAt) return null;
  if (!latest.endedAt || latest.endedAt >= today)
    return {
      title: `월경 중 · ${between(latest.startedAt, today) + 1}일차`,
      text: "일부 사람은 이 시기에 배변 횟수가 늘거나 묽은 변·복부 불편을 경험할 수 있어요. 평소 패턴과 비교해 보세요.",
    };
  if (!average) return null;
  const day = between(latest.startedAt, today) + 1;
  if (day > average + 7) return null;
  const ovulationDay = average - 14;
  if (day >= average - 6)
    return {
      title: "월경 전 추정 단계",
      text: "일부 사람은 호르몬 변화와 함께 변비나 복부 팽만을 느껴요. 수분·식사·배변 경험을 함께 기록해 내 패턴을 살펴보세요.",
    };
  if (day >= ovulationDay - 2 && day <= ovulationDay + 2)
    return {
      title: "배란 전후 추정 단계",
      text: "몸의 변화는 개인차가 커요. 변비·설사 여부를 단정하기보다 이번 주 장 컨디션을 가볍게 관찰해 보세요.",
    };
  if (day > ovulationDay + 2)
    return {
      title: "배란 이후 추정 단계",
      text: "배란이 지난 뒤에는 호르몬 변화로 배변이 달라질 수 있어요. 주기 추정은 기록이 쌓일수록 더 가까워져요.",
    };
  return {
    title: "월경 후 추정 단계",
    text: "주기 추정은 기록이 쌓일수록 더 가까워져요. 월경 시작일과 종료일을 계속 기록해 주세요.",
  };
}
