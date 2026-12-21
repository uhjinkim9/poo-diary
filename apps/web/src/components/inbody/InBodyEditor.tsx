"use client";

import {
  INBODY_CSV_HEADERS,
  INBODY_IMPORT_LIMIT,
  parseInBodyCsv,
  parseInBodyKstTimestamp,
} from "@poo-diary/shared";
import type {InBodyMeasurement, InBodyMetric} from "@poo-diary/shared";
import Link from "next/link";
import {useRef, useState} from "react";
import type {FormEvent} from "react";
import {useSaveInBody} from "@/hooks/useInBody";
import {
  INBODY_PRIMARY_METRICS,
  inBodyDay,
  inBodyTime,
  inBodyValue,
} from "@/lib/inbodyDisplay";

const MAX_CSV_BYTES = 2 * 1024 * 1024;
const INPUT_STYLE =
  "w-full min-w-0 rounded-xl border border-amber-200 bg-white p-2.5 text-sm";
const LABEL_STYLE = "text-xs font-semibold text-amber-800";
const metricKeys = Object.keys(INBODY_CSV_HEADERS) as InBodyMetric[];

export function InBodyEditor({date}: {date?: string}) {
  const [mode, setMode] = useState<"manual" | "csv">("manual");
  const [preview, setPreview] = useState<ReturnType<
    typeof parseInBodyCsv
  > | null>(null);
  const [previewLimit, setPreviewLimit] = useState(50);
  const [reading, setReading] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    error?: boolean;
  }>();
  const readVersion = useRef(0);
  const save = useSaveInBody();
  const inputId = "inbody-csv";
  const day =
    date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : inBodyDay(new Date());

  async function loadCsv(file?: File) {
    const version = ++readVersion.current;
    setPreview(null);
    setPreviewLimit(50);
    setFeedback(undefined);
    setReading(Boolean(file));
    if (!file) return;
    try {
      if (file.size > MAX_CSV_BYTES)
        throw new Error("2MB 이하의 CSV 파일을 선택해 주세요.");
      const parsed = parseInBodyCsv(await file.text());
      if (parsed.records.length > INBODY_IMPORT_LIMIT) {
        throw new Error(
          `한 번에 최대 ${INBODY_IMPORT_LIMIT}건을 가져올 수 있어요.`,
        );
      }
      if (
        new TextEncoder().encode(JSON.stringify({records: parsed.records}))
          .length >
        1024 * 1024
      ) {
        throw new Error(
          "저장할 데이터가 너무 커요. CSV를 나눠서 업로드해 주세요.",
        );
      }
      if (version === readVersion.current) setPreview(parsed);
    } catch (error) {
      if (version === readVersion.current) {
        setFeedback({
          message:
            error instanceof Error ? error.message : "파일을 읽지 못했어요.",
          error: true,
        });
      }
    } finally {
      if (version === readVersion.current) setReading(false);
    }
  }

  async function saveRecords(input: InBodyMeasurement | InBodyMeasurement[]) {
    setFeedback(undefined);
    try {
      const {saved} = await save.mutateAsync(input);
      setFeedback({message: `${saved}건을 저장했어요.`});
      if (Array.isArray(input)) setPreview(null);
    } catch {
      setFeedback({
        message:
          "인바디 기록을 저장하지 못했어요. 로그인 상태를 확인한 뒤 다시 시도해 주세요.",
        error: true,
      });
    }
  }

  function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const digits = String(form.get("measuredAt") ?? "").replace(/[-T:]/g, "");
    const measuredAt = parseInBodyKstTimestamp(
      digits.length === 12 ? digits + "00" : digits,
    );
    if (!measuredAt) {
      setFeedback({message: "측정 날짜와 시각을 확인해 주세요.", error: true});
      return;
    }
    const values = {} as Record<InBodyMetric, number | null>;
    for (const key of metricKeys) {
      const raw = form.get(key);
      values[key] = typeof raw === "string" && raw !== "" ? Number(raw) : null;
    }
    if (metricKeys.every((key) => values[key] === null)) {
      setFeedback({
        message: "측정 항목을 하나 이상 입력해 주세요.",
        error: true,
      });
      return;
    }
    void saveRecords({
      measuredAt,
      device: String(form.get("device") ?? "").trim() || null,
      ...values,
    });
  }

  return (
    <main className="mx-auto min-h-[100dvh] max-w-md px-5 pb-28">
      <header className="pt-10 pb-5">
        <Link
          href="/stats?category=inbody"
          className="text-sm font-semibold text-inbody-700"
        >
          ← 인바디 분석
        </Link>
        <h1 className="mt-3 text-3xl font-black text-amber-900">인바디 기록</h1>
      </header>
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-amber-100/60 p-1">
        {(["manual", "csv"] as const).map((option) => (
          <button
            key={option}
            type="button"
            disabled={save.isPending}
            aria-pressed={mode === option}
            onClick={() => {
              setMode(option);
              setFeedback(undefined);
            }}
            className={`rounded-xl py-2 text-sm font-bold ${mode === option ? "bg-white text-amber-900 shadow-sm" : "text-amber-700"}`}
          >
            {option === "manual" ? "직접 입력" : "CSV 업로드"}
          </button>
        ))}
      </div>
      {mode === "manual" ? (
        <form
          onSubmit={submitManual}
          className="card space-y-4 p-4"
        >
          <label className="block space-y-1">
            <span className={LABEL_STYLE}>측정 시각 (한국시간)</span>
            <input
              type="datetime-local"
              name="measuredAt"
              defaultValue={`${day}T${inBodyTime(new Date())}`}
              required
              className={INPUT_STYLE}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            {INBODY_PRIMARY_METRICS.map(({key, label, unit}) => (
              <label
                key={key}
                className="space-y-1"
              >
                <span className={LABEL_STYLE}>
                  {label} ({unit})
                </span>
                <input
                  type="number"
                  name={key}
                  min="0"
                  max={key === "bodyFatPercent" ? 100 : undefined}
                  step="any"
                  inputMode="decimal"
                  className={INPUT_STYLE}
                />
              </label>
            ))}
          </div>
          <details className="text-sm text-amber-900">
            <summary className={`cursor-pointer ${LABEL_STYLE}`}>
              추가 측정 항목
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className={LABEL_STYLE}>측정장비</span>
                <input
                  name="device"
                  maxLength={200}
                  className={INPUT_STYLE}
                />
              </label>
              {metricKeys
                .filter(
                  (key) =>
                    !INBODY_PRIMARY_METRICS.some(
                      (metric) => metric.key === key,
                    ),
                )
                .map((key) => (
                  <label
                    key={key}
                    className="space-y-1"
                  >
                    <span className={LABEL_STYLE}>
                      {INBODY_CSV_HEADERS[key]}
                    </span>
                    <input
                      type="number"
                      name={key}
                      min="0"
                      step="any"
                      inputMode="decimal"
                      className={INPUT_STYLE}
                    />
                  </label>
                ))}
            </div>
          </details>
          <button
            type="submit"
            disabled={save.isPending}
            className="btn-primary w-full py-3 text-sm"
          >
            {save.isPending ? "저장 중…" : "저장"}
          </button>
        </form>
      ) : (
        <section className="card space-y-4 p-4">
          <label
            htmlFor={inputId}
            className={`block ${LABEL_STYLE}`}
          >
            InBody CSV 파일
          </label>
          <input
            id={inputId}
            type="file"
            accept=".csv,text/csv"
            disabled={save.isPending}
            className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-inbody-100 file:px-3 file:py-2 file:font-semibold file:text-inbody-800"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void loadCsv(file);
            }}
          />
          {reading && (
            <p
              role="status"
              className="text-sm text-gray-600"
            >
              파일을 읽는 중…
            </p>
          )}
          {preview && (
            <>
              <p className="text-sm font-semibold text-amber-900">
                저장 가능한 기록 {preview.records.length}건
              </p>
              {preview.errors.length > 0 && (
                <div
                  className="rounded-xl bg-red-50 p-3 text-xs text-red-800"
                  role="alert"
                >
                  <p>
                    오류가 있는 {preview.errors.length}건은 저장 대상에서
                    제외돼요.
                  </p>
                  <ul className="mt-1 space-y-1">
                    {preview.errors.slice(0, 5).map(({row, message}) => (
                      <li key={row}>
                        CSV {row}번째 레코드 · {message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {preview.records.length > 0 && (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full whitespace-nowrap text-left text-xs">
                      <caption className="sr-only">
                        CSV 미리보기 (한국시간)
                      </caption>
                      <thead className="bg-inbody-50 text-inbody-900">
                        <tr>
                          <th className="p-2">측정 시각</th>
                          {INBODY_PRIMARY_METRICS.map(({key, label}) => (
                            <th
                              key={key}
                              className="p-2"
                            >
                              {label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {preview.records
                          .slice(0, previewLimit)
                          .map((record, index) => (
                            <tr
                              key={index}
                              className="border-b border-gray-100"
                            >
                              <td className="p-2">
                                {inBodyDay(record.measuredAt)}
                                <br />
                                {inBodyTime(record.measuredAt)}
                              </td>
                              {INBODY_PRIMARY_METRICS.map(({key, unit}) => (
                                <td
                                  key={key}
                                  className="p-2"
                                >
                                  {inBodyValue(record[key], unit)}
                                </td>
                              ))}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  {previewLimit < preview.records.length && (
                    <button
                      type="button"
                      onClick={() => setPreviewLimit((limit) => limit + 50)}
                      className="text-sm font-bold text-inbody-800"
                    >
                      미리보기 더 보기
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={save.isPending}
                    onClick={() => void saveRecords(preview.records)}
                    className="btn-primary w-full py-3 text-sm"
                  >
                    {save.isPending ? "저장 중…" : "일괄 저장"}
                  </button>
                </>
              )}
              {preview.records.length === 0 && (
                <p className="text-sm text-gray-600">
                  저장할 측정 기록이 없어요.
                </p>
              )}
            </>
          )}
        </section>
      )}
      {feedback && (
        <p
          role={feedback.error ? "alert" : "status"}
          className={`mt-4 text-sm font-semibold ${feedback.error ? "text-red-700" : "text-emerald-800"}`}
        >
          {feedback.message}
        </p>
      )}
    </main>
  );
}
