"use client";

import {apiClient} from "@/lib/apiClient";
import {useState} from "react";

function filenameFromHeader(header: unknown, fallback: string): string {
  if (typeof header !== "string") return fallback;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1]?.trim() || fallback;
}

export function DataExportCard({cycleEnabled}: {cycleEnabled: boolean}) {
  const [isExporting, setIsExporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function download() {
    setIsExporting(true);
    setMessage(null);
    setFailed(false);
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
      setMessage("기록을 JSON 파일로 내려받았어요.");
    } catch {
      setFailed(true);
      setMessage("기록을 내려받지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      const createdUrl = objectUrl;
      if (createdUrl) {
        window.setTimeout(() => URL.revokeObjectURL(createdUrl), 1_000);
      }
      setIsExporting(false);
    }
  }

  return (
    <section className="card mt-4 p-5" aria-labelledby="data-export-title">
      <p className="text-xs font-bold tracking-widest text-amber-500">BACKUP</p>
      <h2
        id="data-export-title"
        className="mt-1 text-lg font-black text-amber-900"
      >
        내 기록 백업
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-gray-500">
        식단·배변·운동·인바디{cycleEnabled ? "·월경 주기" : ""} 기록을 JSON
        파일 하나로 저장해요.
      </p>
      <button
        type="button"
        disabled={isExporting}
        onClick={() => void download()}
        className="btn-outline mt-4 w-full py-2.5 text-xs"
      >
        {isExporting ? "내려받는 중…" : "내 기록 백업(JSON 다운로드)"}
      </button>
      {message && (
        <p
          role={failed ? "alert" : "status"}
          className={`mt-2 text-xs ${failed ? "text-rose-600" : "text-teal-700"}`}
        >
          {message}
        </p>
      )}
    </section>
  );
}
