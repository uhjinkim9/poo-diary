"use client";

import Link from "next/link";
import {useState} from "react";
import {
  compositionGoalComment,
  GOAL_MODE_LABELS,
  isPositiveCompositionChange,
  type GoalMode,
  type InBodyRecord,
} from "@poo-diary/shared";
import {useDeleteInBody, useInBody} from "@/hooks/useInBody";
import {
  INBODY_PRIMARY_METRICS,
  inBodyDay,
  inBodyTime,
  inBodyValue,
} from "@/lib/inbodyDisplay";
import {InBodySummary} from "./InBodySummary";

const TREND_METRICS = INBODY_PRIMARY_METRICS.slice(0, 3);
const HISTORY_PAGE_SIZE = 5;

function TrendChart({
  records,
  metric,
}: {
  records: InBodyRecord[];
  metric: (typeof TREND_METRICS)[number];
}) {
  const points = records.flatMap((record) => {
    const value = record[metric.key];
    return value === null ? [] : [{...record, value}];
  });
  const scale = Math.max(1, ...points.map(({value}) => value));

  return (
    <section className="rounded-xl bg-inbody-50 p-3">
      <h3 className="text-sm font-bold text-inbody-900">
        {metric.label} ({metric.unit})
      </h3>
      {points.length === 0 ? (
        <p className="mt-2 text-xs text-gray-600">측정값이 없어요.</p>
      ) : (
        <ul className="mt-2 flex items-end gap-1">
          {points.map(({id, measuredAt, value}) => {
            const date = inBodyDay(measuredAt);
            return (
              <li
                key={id}
                className="flex min-w-0 flex-1 flex-col items-center gap-1 text-[10px] text-inbody-900"
              >
                <span className="font-semibold">{value}</span>
                <span
                  aria-hidden="true"
                  className="w-full max-w-10 rounded-t bg-inbody-500"
                  style={{height: Math.max(2, (value / scale) * 76)}}
                />
                <time
                  dateTime={measuredAt}
                  title={`${date} ${inBodyTime(measuredAt)}`}
                  className="whitespace-nowrap text-[9px]"
                >
                  {date.slice(5).replace("-", "/")}
                </time>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function InBodyStats({goalMode}: {goalMode: GoalMode}) {
  const {data: records = [], isPending, isError} = useInBody();
  const remove = useDeleteInBody();
  const [visibleCount, setVisibleCount] = useState(HISTORY_PAGE_SIZE);
  const [deleteError, setDeleteError] = useState(false);
  const [latest, previous] = records;
  const deltaFor = (key: (typeof INBODY_PRIMARY_METRICS)[number]["key"]) => {
    const value = latest?.[key];
    const before = previous?.[key];
    return value != null && before != null
      ? Number((value - before).toFixed(2))
      : null;
  };
  const changes = {
    weightKg: deltaFor("weightKg"),
    skeletalMuscleKg: deltaFor("skeletalMuscleKg"),
    bodyFatKg: deltaFor("bodyFatKg"),
    bodyFatPercent: deltaFor("bodyFatPercent"),
  };
  const trend = records.slice(0, 8).reverse();

  return (
    <div className="space-y-4 pb-8">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-black text-amber-900">인바디</h2>
        <Link
          href="/inbody/new"
          className="rounded-xl bg-inbody-700 px-3 py-2 text-xs font-bold text-white"
        >
          + 인바디 기록
        </Link>
      </header>
      {isPending && (
        <p
          role="status"
          className="card p-4 text-sm text-gray-600"
        >
          불러오는 중…
        </p>
      )}
      {isError && (
        <p
          role="alert"
          className="card p-4 text-sm text-red-700"
        >
          인바디 기록을 불러오지 못했어요.
        </p>
      )}
      {!isPending && !isError && !latest && (
        <p className="card p-4 text-sm text-gray-600">
          아직 인바디 측정 기록이 없어요.
        </p>
      )}
      {latest && (
        <>
          <section className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h3 className="font-black text-amber-900">최신 측정</h3>
              <time
                dateTime={latest.measuredAt}
                className="text-xs text-gray-600"
              >
                {inBodyDay(latest.measuredAt)} {inBodyTime(latest.measuredAt)}
              </time>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              {INBODY_PRIMARY_METRICS.map(({key, label, unit}) => {
                const value = latest[key];
                const delta = changes[key];
                const positive = isPositiveCompositionChange(
                  goalMode,
                  key,
                  delta,
                );
                return (
                  <div
                    key={key}
                    className="rounded-xl bg-amber-50 p-2.5"
                  >
                    <dt className="text-xs font-semibold text-amber-800">
                      {label}
                    </dt>
                    <dd className="mt-1 text-lg font-black text-amber-950">
                      {inBodyValue(value, unit)}
                    </dd>
                    <dd
                      className={`text-xs ${positive ? "font-semibold text-emerald-800" : "text-gray-600"}`}
                    >
                      Δ{" "}
                      {delta === null
                        ? "—"
                        : `${delta > 0 ? "+" : ""}${delta}${unit === "%" ? "%p" : unit}`}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {previous && (
              <p className="mt-2 text-xs text-gray-600">
                직전 측정 {inBodyDay(previous.measuredAt)}{" "}
                {inBodyTime(previous.measuredAt)} 대비
              </p>
            )}
            <p className="mt-2 text-sm text-amber-950">
              <span className="mr-1.5 text-xs font-bold text-amber-800">
                {GOAL_MODE_LABELS[goalMode]}
              </span>
              {compositionGoalComment(goalMode, changes)}
            </p>
          </section>
          <section className="card space-y-3 p-4">
            <h3 className="font-black text-amber-900">
              측정 추이{" "}
              <span className="text-xs font-normal text-gray-600">
                최근 {trend.length}회
              </span>
            </h3>
            {TREND_METRICS.map((metric) => (
              <TrendChart
                key={metric.key}
                records={trend}
                metric={metric}
              />
            ))}
          </section>
          <section className="card space-y-3 p-4">
            <h3 className="font-black text-amber-900">측정 이력</h3>
            {deleteError && (
              <p
                role="alert"
                className="text-sm text-red-700"
              >
                기록을 삭제하지 못했어요. 다시 시도해 주세요.
              </p>
            )}
            <ul className="space-y-3">
              {records.slice(0, visibleCount).map((record) => (
                <li key={record.id}>
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-1 text-xs">
                    <span className="text-gray-600">
                      {inBodyDay(record.measuredAt)}{" "}
                      {record.device && `· ${record.device}`}
                    </span>
                    <button
                      type="button"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (
                          !window.confirm("이 인바디 측정 기록을 삭제할까요?")
                        )
                          return;
                        setDeleteError(false);
                        remove.mutate(record.id, {
                          onError: () => setDeleteError(true),
                        });
                      }}
                      className="font-bold text-red-700"
                    >
                      삭제
                    </button>
                  </div>
                  <InBodySummary records={[record]} />
                  <p className="mt-1 text-xs text-gray-600">
                    체지방률 {inBodyValue(record.bodyFatPercent, "%")}
                  </p>
                </li>
              ))}
            </ul>
            {visibleCount < records.length && (
              <button
                type="button"
                className="text-sm font-bold text-inbody-800"
                onClick={() => setVisibleCount((count) => count + HISTORY_PAGE_SIZE)}
              >
                이전 측정 더 보기
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
}
