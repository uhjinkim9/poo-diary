/** `GET /export`가 만드는 기록 내보내기 JSON의 현재 형식 버전. */
export const EXPORT_FORMAT_VERSION = 1;

/** 화면에서 JSON 내보내기 파일로 가져올 수 있는 최대 파일 크기(10MB). */
export const EXPORT_IMPORT_MAX_FILE_BYTES = 10 * 1024 * 1024;

export interface ExportImportDomainResult {
  added: number;
  skipped: number;
}

export interface ExportImportDomainResults {
  diaryEntries: ExportImportDomainResult;
  dailyBowelStatuses: ExportImportDomainResult;
  foodEntries: ExportImportDomainResult;
  workoutSessions: ExportImportDomainResult;
  inBodyRecords: ExportImportDomainResult;
  menstrualCycles: ExportImportDomainResult;
}

export type ExportImportDomain = keyof ExportImportDomainResults;

/** `POST /export/import` 결과. 도메인별로 새로 추가한 건수와 건너뛴 건수를 돌려준다. */
export interface ExportImportResult {
  formatVersion: number;
  importedAt: string;
  summary: {
    added: number;
    skipped: number;
  };
  results: ExportImportDomainResults;
}
