"use client";

import {
  EXPORT_FORMAT_VERSION,
  EXPORT_IMPORT_MAX_FILE_BYTES,
  type ExportImportDomainResults,
  type ExportImportResult,
} from "@poo-diary/shared";
import {useQueryClient} from "@tanstack/react-query";
import {useRef, useState, type ChangeEvent} from "react";
import {apiClient} from "@/lib/apiClient";
import {extractApiErrorMessage} from "@/lib/apiError";

const MAX_FILE_MB = Math.round(EXPORT_IMPORT_MAX_FILE_BYTES / (1024 * 1024));

const DOMAIN_LABELS: {
  key: keyof ExportImportDomainResults;
  label: string;
}[] = [
  {key: "diaryEntries", label: "배변 일지"},
  {key: "dailyBowelStatuses", label: "배변 상태"},
  {key: "foodEntries", label: "식단"},
  {key: "workoutSessions", label: "운동"},
  {key: "inBodyRecords", label: "인바디"},
  {key: "menstrualCycles", label: "월경 주기"},
];

const INVALIDATED_QUERY_KEYS = [
  ["diary"],
  ["food"],
  ["workouts"],
  ["inbody"],
  ["menstrual-cycles"],
  ["advice"],
  ["suggestions"],
];

function filenameFromHeader(header: unknown, fallback: string): string {
  if (typeof header !== "string") return fallback;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1]?.trim() || fallback;
}

/** API에 보내기 전에 JSON 파싱과 최소한의 형식(formatVersion)을 확인한다. */
function parseExportFile(text: string): unknown {
  const normalized = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  let parsed: unknown;
  try {
    parsed = JSON.parse(normalized);
  } catch {
    throw new Error(
      "JSON 파일을 읽을 수 없어요. 푸다이어리에서 내보낸 JSON 파일인지 확인해 주세요.",
    );
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(
      "내보내기 파일 형식이 아니에요. 푸다이어리에서 내보낸 JSON 파일을 선택해 주세요.",
    );
  }
  const formatVersion = (parsed as {formatVersion?: unknown}).formatVersion;
  if (typeof formatVersion !== "number") {
    throw new Error(
      "내보내기 파일에 버전 정보가 없어요. 푸다이어리에서 내보낸 JSON 파일인지 확인해 주세요.",
    );
  }
  if (formatVersion !== EXPORT_FORMAT_VERSION) {
    throw new Error(
      `지원하지 않는 내보내기 파일 버전이에요. (버전 ${formatVersion})`,
    );
  }
  return parsed;
}

function importErrorMessage(error: unknown): string {
  const status = (error as {response?: {status?: number}} | null)?.response
    ?.status;
  if (status === 413) {
    return `파일이 너무 커요. ${MAX_FILE_MB}MB 이하의 JSON 파일을 선택해 주세요.`;
  }
  if ((error as {code?: string} | null)?.code === "ECONNABORTED") {
    return "가져오는 데 시간이 너무 오래 걸려요. 잠시 후 다시 시도해 주세요.";
  }
  return extractApiErrorMessage(
    error,
    "기록을 가져오지 못했어요. 파일을 확인하고 잠시 후 다시 시도해 주세요.",
  );
}

export function DataExportCard({cycleEnabled}: {cycleEnabled: boolean}) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importFailed, setImportFailed] = useState(false);
  const [importSummary, setImportSummary] = useState<ExportImportResult | null>(
    null,
  );

  async function download() {
    setIsExporting(true);
    setExportMessage(null);
    setExportFailed(false);
    let objectUrl: string | null = null;
    try {
      const response = await apiClient.get<Blob>("/export", {
        responseType: "blob",
        timeout: 30_000,
      });
      const fallback = `poo-diary-export-${new Date().toISOString().slice(0, 10)}.json`;
      const filename = filenameFromHeader(
        response.headers["content-disposition"],
        fallback,
      );
      objectUrl = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setExportMessage("기록을 JSON 파일로 내보냈어요.");
    } catch {
      setExportFailed(true);
      setExportMessage(
        "기록을 내보내지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    } finally {
      const createdUrl = objectUrl;
      if (createdUrl) {
        window.setTimeout(() => URL.revokeObjectURL(createdUrl), 1_000);
      }
      setIsExporting(false);
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // 같은 파일을 다시 고를 수 있도록 input 값을 비운다.
    event.target.value = "";
    if (!file) return;
    setImportMessage(null);
    setImportFailed(false);
    setImportSummary(null);
    if (file.size === 0) {
      setImportFailed(true);
      setImportMessage(
        "빈 파일이에요. 푸다이어리에서 내보낸 JSON 파일을 선택해 주세요.",
      );
      return;
    }
    if (file.size > EXPORT_IMPORT_MAX_FILE_BYTES) {
      setImportFailed(true);
      setImportMessage(
        `파일이 너무 커요. ${MAX_FILE_MB}MB 이하의 JSON 파일을 선택해 주세요.`,
      );
      return;
    }
    setIsImporting(true);
    try {
      const payload = parseExportFile(await file.text());
      const {data} = await apiClient.post<ExportImportResult>(
        "/export/import",
        payload,
        {timeout: 60_000},
      );
      setImportSummary(data);
      setImportMessage(
        `추가 ${data.summary.added}건 · 중복 건너뜀 ${data.summary.skipped}건`,
      );
      void Promise.all(
        INVALIDATED_QUERY_KEYS.map((queryKey) =>
          queryClient.invalidateQueries({queryKey}),
        ),
      );
    } catch (error) {
      setImportFailed(true);
      setImportMessage(importErrorMessage(error));
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <section className="card mt-4 p-5" aria-labelledby="data-export-title">
      <p className="text-xs font-bold tracking-widest text-amber-500">EXPORT</p>
      <h2
        id="data-export-title"
        className="mt-1 text-lg font-black text-amber-900"
      >
        내 기록 내보내기
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-gray-500">
        식단·배변·운동·인바디{cycleEnabled ? "·월경 주기" : ""} 기록을 JSON
        파일 하나로 내보내요.
      </p>
      <button
        type="button"
        disabled={isExporting || isImporting}
        onClick={() => void download()}
        className="btn-outline mt-4 w-full py-2.5 text-xs"
      >
        {isExporting ? "내보내는 중…" : "내 기록 내보내기 (JSON)"}
      </button>
      {exportMessage && (
        <p
          role={exportFailed ? "alert" : "status"}
          className={`mt-2 text-xs ${exportFailed ? "text-rose-600" : "text-teal-700"}`}
        >
          {exportMessage}
        </p>
      )}

      <div className="mt-5 border-t border-amber-100 pt-4">
        <p className="text-xs font-bold tracking-widest text-amber-500">
          IMPORT
        </p>
        <h3 className="mt-1 text-sm font-black text-amber-900">
          기록 가져오기
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-gray-500">
          내보낸 JSON 파일을 불러오면 새 기록만 추가하고 이미 있는 기록은
          건너뛰어요.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="가져올 JSON 파일 선택"
          onChange={(event) => void importFile(event)}
        />
        <button
          type="button"
          disabled={isImporting || isExporting}
          onClick={() => fileInputRef.current?.click()}
          className="btn-outline mt-4 w-full py-2.5 text-xs"
        >
          {isImporting ? "가져오는 중…" : "기록 가져오기 (JSON 업로드)"}
        </button>
        {importMessage && (
          <div
            role={importFailed ? "alert" : "status"}
            className={`mt-2 text-xs ${importFailed ? "text-rose-600" : "text-teal-700"}`}
          >
            <p className={importSummary ? "font-bold" : undefined}>
              {importMessage}
            </p>
            {importSummary && (
              <ul className="mt-1 space-y-0.5 text-[11px] text-gray-500">
                {DOMAIN_LABELS.map(({key, label}) => {
                  const {added, skipped} = importSummary.results[key];
                  if (!added && !skipped) return null;
                  return (
                    <li key={key}>
                      {label} 추가 {added}건
                      {skipped > 0 ? ` · 중복 ${skipped}건` : ""}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
