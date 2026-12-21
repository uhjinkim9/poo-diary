"use client";

import {useMemo, useState} from "react";
import Link from "next/link";
import {
  KoreanCalendar,
  type CalendarTheme,
  type DayCellContext,
} from "calendar-mercury-lab";
import type {MenstrualCycle} from "@poo-diary/shared";
import {
  useCreateCycle,
  useCycles,
  useDeleteCycle,
  useFinishCycle,
  useUpdateCycle,
} from "@/hooks/useCycle";
import {useProfile} from "@/hooks/useProfile";

const DAY = 86_400_000;
const todayKey = () =>
  new Date().toLocaleDateString("en-CA", {timeZone: "Asia/Seoul"});
const utc = (value: string) => new Date(`${value}T00:00:00Z`);
const between = (from: string, to: string) =>
  Math.round((utc(to).getTime() - utc(from).getTime()) / DAY);
const add = (value: string, days: number) => {
  const date = utc(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const formatDate = (value: string) => value.replaceAll("-", ".");

const CYCLE_CALENDAR_THEME: CalendarTheme = {
  "--kc-bg": "#fffdf9",
  "--kc-surface": "#fff8f3",
  "--kc-border": "#f4e4c5",
  "--kc-text": "#783707",
  "--kc-text-muted": "#907969",
  "--kc-primary": "#e8798c",
  "--kc-primary-light": "#fff1f2",
  "--kc-holiday": "#df6259",
  "--kc-today-bg": "#fff7eb",
  "--kc-weekend": "#63b5d8",
};

function summary(cycles: MenstrualCycle[]) {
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
  };
}

/** 평균 주기를 기준으로 한 참고용 예측이다. */
function calculateFertilityPredictions(cycles: MenstrualCycle[]) {
  const {ordered, average} = summary(cycles);
  const latest = ordered.at(-1);
  if (!latest || !average) return [];
  return Array.from({length: 12}, (_, index) => {
    const nextPeriod = add(latest.startedAt, average * (index + 1));
    const ovulation = add(nextPeriod, -14);
    return {
      nextPeriod,
      ovulation,
      fertileDates: Array.from({length: 6}, (_, day) =>
        add(ovulation, day - 5),
      ),
    };
  });
}

function bowelPhase(cycles: MenstrualCycle[], today: string) {
  const {ordered, average} = summary(cycles);
  const latest = ordered.at(-1);
  if (!latest) return null;
  if (latest.startedAt <= today && (!latest.endedAt || latest.endedAt >= today))
    return {
      title: `월경 중 · ${between(latest.startedAt, today) + 1}일차`,
      text: "일부 사람은 이 시기에 배변 횟수가 늘거나 묽은 변·복부 불편을 경험할 수 있어요. 평소 패턴과 비교해 보세요.",
    };
  if (!average || !latest.endedAt || today < latest.endedAt) return null;
  const day = between(latest.startedAt, today) + 1;
  if (day > average + 7) return null;
  if (day >= average - 6)
    return {
      title: "월경 전 추정 단계",
      text: "일부 사람은 호르몬 변화와 함께 변비나 복부 팽만을 느껴요. 수분·식사·배변 경험을 함께 기록해 내 패턴을 살펴보세요.",
    };
  if (day >= 12 && day <= 16)
    return {
      title: "배란 전후 추정 단계",
      text: "몸의 변화는 개인차가 커요. 변비·설사 여부를 단정하기보다 이번 주 장 컨디션을 가볍게 관찰해 보세요.",
    };
  return {
    title: "월경 후 추정 단계",
    text: "주기 추정은 기록이 쌓일수록 더 가까워져요. 월경 시작일과 종료일을 계속 기록해 주세요.",
  };
}

export default function CyclePage() {
  const {data: profile, isPending} = useProfile();
  if (isPending)
    return (
      <main className="mx-auto max-w-md p-5 text-sm text-gray-600">
        주기 설정을 불러오는 중이에요.
      </main>
    );
  if (profile?.cycleEnabled === false) {
    return (
      <main className="mx-auto max-w-md p-5">
        <p className="card p-5 text-sm text-gray-600">
          월경 주기 관리가 꺼져 있어요.{" "}
          <Link
            href="/profile"
            className="font-bold text-amber-800 underline"
          >
            프로필 설정
          </Link>
        </p>
      </main>
    );
  }
  return <CycleContent />;
}

function CycleContent() {
  const today = todayKey();
  const [calendarDate, setCalendarDate] = useState(today);
  const [selected, setSelected] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<MenstrualCycle | null>(null);
  const [editStartedAt, setEditStartedAt] = useState("");
  const [editEndedAt, setEditEndedAt] = useState("");
  const {data: cycles = [], isLoading} = useCycles();
  const create = useCreateCycle();
  const finish = useFinishCycle();
  const remove = useDeleteCycle();
  const update = useUpdateCycle();
  const data = useMemo(() => summary(cycles), [cycles]);
  const fertilityPredictions = useMemo(
    () => calculateFertilityPredictions(cycles),
    [cycles],
  );
  const upcomingFertility = fertilityPredictions
    .filter((prediction) => prediction.fertileDates.at(-1)! >= today)
    .slice(0, 2);
  const nextFertility = upcomingFertility[0] ?? null;
  const phase = useMemo(() => bowelPhase(cycles, today), [cycles, today]);
  const active = cycles.find((item) => !item.endedAt);
  const predicted = useMemo(
    () =>
      new Set(fertilityPredictions.map((prediction) => prediction.nextPeriod)),
    [fertilityPredictions],
  );
  const fertileDates = useMemo(
    () =>
      new Set(
        fertilityPredictions.flatMap((prediction) => prediction.fertileDates),
      ),
    [fertilityPredictions],
  );
  const ovulationDates = useMemo(
    () =>
      new Set(fertilityPredictions.map((prediction) => prediction.ovulation)),
    [fertilityPredictions],
  );
  const daysUntilNextPeriod = nextFertility
    ? between(today, nextFertility.nextPeriod)
    : null;
  const nextPeriodLabel =
    daysUntilNextPeriod === null
      ? "기록 중"
      : daysUntilNextPeriod === 0
        ? "오늘 예정"
        : daysUntilNextPeriod > 0
          ? `${daysUntilNextPeriod}일 전`
          : "예정일 지남";
  const cycleForDate = cycles.find(
    (item) => selected >= item.startedAt && selected <= (item.endedAt ?? today),
  );
  const selectedIsFertile = fertileDates.has(selected);
  const selectedIsOvulation = ovulationDates.has(selected);
  const selectedIsPredicted = predicted.has(selected);
  const isPeriod = (date: string) =>
    cycles.some(
      (item) => date >= item.startedAt && date <= (item.endedAt ?? today),
    );
  const getCycleDayClassName = ({date}: DayCellContext) => {
    const classes: string[] = [];
    if (isPeriod(date)) classes.push("cycle-period");
    if (date === selected) classes.push("cycle-selected");
    return classes.join(" ");
  };
  const renderCycleDayContent = ({date}: DayCellContext) => {
    const isFertile = fertileDates.has(date);
    const isOvulation = ovulationDates.has(date);
    const isPredicted = predicted.has(date);
    if (!isFertile && !isOvulation && !isPredicted) return null;
    const labels = [
      isPredicted && "예상 월경 시작일",
      isFertile && "예상 가임기",
      isOvulation && "예상 배란일",
    ]
      .filter(Boolean)
      .join(", ");
    return (
      <div
        className="cycle-markers"
        aria-label={labels}
      >
        {isPredicted && (
          <span className="cycle-marker cycle-marker--predicted" />
        )}
        {isFertile && <span className="cycle-marker cycle-marker--fertile" />}
        {isOvulation && (
          <span className="cycle-marker cycle-marker--ovulation" />
        )}
      </div>
    );
  };
  const start = async () => {
    setError(null);
    try {
      await create.mutateAsync({startedAt: selected});
    } catch {
      setError("진행 중인 월경 기록이 있다면 먼저 종료해 주세요.");
    }
  };
  const end = async () => {
    if (!active) return;
    setError(null);
    try {
      await finish.mutateAsync({id: active.id, dto: {endedAt: selected}});
    } catch {
      setError("종료일은 시작일보다 빠를 수 없어요.");
    }
  };
  const openEdit = (cycle: MenstrualCycle) => {
    setEditing(cycle);
    setEditStartedAt(cycle.startedAt);
    setEditEndedAt(cycle.endedAt ?? "");
    setError(null);
  };
  const saveEdit = async () => {
    if (!editing) return;
    setError(null);
    try {
      await update.mutateAsync({
        id: editing.id,
        dto: {startedAt: editStartedAt, endedAt: editEndedAt || null},
      });
      setEditing(null);
    } catch {
      setError(
        "시작일·종료일을 확인해 주세요. 다른 진행 중 기록과 겹칠 수 없어요.",
      );
    }
  };

  return (
    <main className="min-h-[100dvh] max-w-md mx-auto p-5 pb-28">
      <header className="pt-10 pb-6">
        <p className="mb-1 text-xs font-medium uppercase tracking-widest text-rose-400">
          Cycle
        </p>
        <h1 className="text-3xl font-black text-amber-900">주기</h1>
      </header>
      <section className="card border border-rose-100 bg-gradient-to-br from-rose-50 to-amber-50 p-5">
        <div className="flex justify-between">
          <div>
            <p className="text-xs font-bold text-rose-500">다음 월경까지</p>
            <p className="mt-1 text-3xl font-black text-rose-900">
              {nextPeriodLabel}
            </p>
            <p className="mt-1 text-xs font-medium text-gray-500">
              평균 월경 주기 {data.average ? `${data.average}일` : "기록 중"}
            </p>
          </div>
          <span className="text-3xl">🌙</span>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-gray-600">
          {data.average && nextFertility
            ? `다음 시작일은 ${formatDate(nextFertility.nextPeriod)} 전후로 예상돼요. 최근 ${Math.min(cycles.length - 1, 6)}개 간격 기준이에요.`
            : "월경 시작일을 두 번 이상 기록하면 평균 주기와 다음 예상일을 보여드려요."}
        </p>
        {nextFertility && (
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-teal-50 p-3 text-teal-900">
              <p className="font-bold">가임기 추정</p>
              <p className="mt-1 font-medium">
                {formatDate(
                  nextFertility.fertileDates.find((date) => date >= today) ??
                    nextFertility.fertileDates[0],
                )}{" "}
                – {formatDate(nextFertility.ovulation)}
              </p>
            </div>
            <div className="rounded-xl bg-violet-50 p-3 text-violet-900">
              <p className="font-bold">배란일 추정</p>
              <p className="mt-1 font-medium">
                {formatDate(nextFertility.ovulation)}
              </p>
            </div>
          </div>
        )}
        {upcomingFertility[1] && (
          <p className="mt-3 text-xs leading-relaxed text-gray-600">
            다음 주기 가임기: {formatDate(upcomingFertility[1].fertileDates[0])}{" "}
            – {formatDate(upcomingFertility[1].ovulation)} · 배란일:{" "}
            {formatDate(upcomingFertility[1].ovulation)}
          </p>
        )}
      </section>
      <section className="card cycle-calendar mt-4 overflow-hidden">
        <KoreanCalendar
          view="month"
          className="cycle-calendar__root"
          currentDate={calendarDate}
          theme={CYCLE_CALENDAR_THEME}
          onNavigate={setCalendarDate}
          onCellClick={({date}) => setSelected(date)}
          getDayClassName={getCycleDayClassName}
          renderDayContent={renderCycleDayContent}
        />
      </section>
      <p className="mt-3 px-1 text-[10px] leading-relaxed text-gray-500">
        🩸 실제 월경 기간　◌ 예상 월경 시작일　● 예상 가임기　● 예상 배란일
      </p>
      {fertilityPredictions.length > 0 && (
        <p className="mt-1 px-1 text-[10px] leading-relaxed text-gray-500">
          가임기·배란일은 평균 주기만으로 계산한 참고용 예측이에요. 피임 또는
          임신 가능 여부를 판단하는 용도로 사용하지 마세요.
        </p>
      )}
      <section className="card mt-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-rose-500">선택한 날짜</p>
            <h2 className="mt-1 text-lg font-black text-amber-900">
              {formatDate(selected)}
            </h2>
          </div>
          {cycleForDate && (
            <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
              🩸 월경 {between(cycleForDate.startedAt, selected) + 1}일차
            </span>
          )}
        </div>
        {cycleForDate ? (
          <div className="mt-4 rounded-2xl bg-rose-50 p-4 text-xs leading-6 text-rose-950">
            <p>월경 시작일　{formatDate(cycleForDate.startedAt)}</p>
            <p>
              월경 종료일　
              {cycleForDate.endedAt
                ? formatDate(cycleForDate.endedAt)
                : "진행 중"}
            </p>
            <p>평균 주기　{data.average ? `${data.average}일` : "기록 중"}</p>
            <button
              type="button"
              onClick={() => openEdit(cycleForDate)}
              className="mt-2 font-bold text-rose-700 underline underline-offset-2"
            >
              기록 수정
            </button>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-xs leading-6 text-gray-600">
            {selectedIsOvulation && <p>🟣 예상 배란일</p>}
            {selectedIsFertile && <p>🟢 예상 가임기</p>}
            {selectedIsPredicted && <p>◌ 예상 월경 시작일</p>}
            {!selectedIsOvulation &&
              !selectedIsFertile &&
              !selectedIsPredicted && (
                <p>이 날짜에 등록된 주기 정보가 없어요.</p>
              )}
            {(selectedIsOvulation ||
              selectedIsFertile ||
              selectedIsPredicted) && (
              <p className="mt-2 text-[11px] text-gray-500">
                최근 기록된 월경 주기를 기준으로 계산한 예상일이에요.
              </p>
            )}
          </div>
        )}
        {active ? (
          <button
            disabled={finish.isPending}
            onClick={end}
            className="btn-primary mt-4 w-full py-3 text-sm"
          >
            {finish.isPending ? "저장 중..." : "이 날로 월경 종료 기록"}
          </button>
        ) : (
          <button
            disabled={create.isPending}
            onClick={start}
            className="btn-primary mt-4 w-full py-3 text-sm"
          >
            {create.isPending ? "저장 중..." : "이 날로 월경 시작 기록"}
          </button>
        )}
        {error && (
          <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>
        )}
      </section>
      {phase && (
        <section className="card mt-4 border border-violet-100 bg-violet-50 p-5">
          <p className="text-xs font-bold text-violet-500">
            내 주기와 장 컨디션
          </p>
          <h2 className="mt-1 text-base font-black text-violet-950">
            {phase.title}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-violet-900/70">
            {phase.text}
          </p>
          <p className="mt-3 text-[10px] text-violet-700/70">
            참고용 안내이며 진단이 아니에요.
          </p>
        </section>
      )}
      <section className="card mt-4 p-5">
        <div className="flex justify-between">
          <h2 className="font-black text-amber-900">최근 월경 기록</h2>
          <span className="text-xs text-gray-400">
            평균 기간 {data.averagePeriod}일
          </span>
        </div>
        {isLoading ? (
          <p className="mt-3 text-xs text-gray-400">불러오는 중...</p>
        ) : cycles.length === 0 ? (
          <p className="mt-3 text-xs text-gray-500">아직 월경 기록이 없어요.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {cycles.slice(0, 5).map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between rounded-xl bg-amber-50 px-3 py-2 text-xs"
              >
                <span>
                  {formatDate(item.startedAt)}{" "}
                  {item.endedAt ? `– ${formatDate(item.endedAt)}` : "· 진행 중"}
                </span>
                <span className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="text-amber-700"
                  >
                    수정
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm("이 월경 기록을 삭제할까요?"))
                        remove.mutate(item.id);
                    }}
                    className="text-rose-500"
                  >
                    삭제
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {editing && (
        <div
          className="fixed inset-0 z-[60] flex items-end bg-black/30"
          role="dialog"
          aria-modal="true"
          aria-label="월경 기록 수정"
        >
          <button
            type="button"
            className="absolute inset-0"
            aria-label="닫기"
            onClick={() => setEditing(null)}
          />
          <section className="relative w-full rounded-t-3xl bg-white p-5 pb-8 shadow-2xl">
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-gray-200" />
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-black text-amber-900">월경 기록 수정</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-sm text-gray-400"
              >
                닫기
              </button>
            </div>
            <label className="text-sm font-bold text-amber-900">시작일</label>
            <input
              type="date"
              value={editStartedAt}
              onChange={(event) => setEditStartedAt(event.target.value)}
              className="mt-2 w-full rounded-xl border bg-gray-50 px-3 py-2 text-sm"
            />
            <label className="mt-4 block text-sm font-bold text-amber-900">
              종료일{" "}
              <span className="font-normal text-gray-400">
                (진행 중이면 비워 두세요)
              </span>
            </label>
            <input
              type="date"
              value={editEndedAt}
              onChange={(event) => setEditEndedAt(event.target.value)}
              className="mt-2 w-full rounded-xl border bg-gray-50 px-3 py-2 text-sm"
            />
            {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}
            <button
              type="button"
              disabled={!editStartedAt || update.isPending}
              onClick={saveEdit}
              className="btn-primary mt-5 w-full py-3 text-sm disabled:opacity-50"
            >
              {update.isPending ? "저장 중..." : "주기 수정 저장"}
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
