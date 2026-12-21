export const INBODY_IMPORT_LIMIT = 2000;

export const INBODY_CSV_HEADERS = {
  weightKg: "체중(kg)",
  skeletalMuscleKg: "골격근량(kg)",
  bodyFatKg: "체지방량(kg)",
  bmi: "BMI(kg/m²)",
  bodyFatPercent: "체지방률(%)",
  bmrKcal: "기초대사량(kcal)",
  score: "인바디점수",
  waistHipRatio: "복부지방률",
  visceralFatLevel: "내장지방레벨(Level)",
  totalBodyWaterL: "체수분(L)",
  proteinKg: "단백질(kg)",
  mineralKg: "무기질(kg)",
} as const;

export type InBodyMetric = keyof typeof INBODY_CSV_HEADERS;
export type InBodyMeasurement = Record<InBodyMetric, number | null> & {
  measuredAt: string;
  device: string | null;
};
export type InBodyRecord = InBodyMeasurement & { id: string };

export function parseInBodyKstTimestamp(value: string): string | null {
  const parts = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(value);
  if (!parts || parts[0] !== value || parts[1] === "0000") return null;
  const [, year, month, day, hour, minute, second] = parts;
  const local = year + "-" + month + "-" + day + "T" + hour + ":" + minute + ":" + second;
  const validation = new Date(local + "Z");
  if (validation.toJSON() !== local + ".000Z") return null;
  return new Date(local + "+09:00").toISOString();
}

function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  for (let index = 0; index < text.length; index++) {
    const symbol = text[index];
    if (quoted) {
      if (symbol === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (symbol === '"') {
        quoted = false;
        closed = true;
      } else {
        field += symbol;
      }
    } else if (symbol === "," || symbol === "\r" || symbol === "\n") {
      row.push(field);
      field = "";
      closed = false;
      if (symbol !== ",") {
        if (symbol === "\r" && text[index + 1] === "\n") index++;
        rows.push(row);
        row = [];
      }
    } else if (symbol === '"' && !field && !closed) {
      quoted = true;
    } else if (symbol === '"' || closed) {
      throw new Error("CSV의 따옴표 형식이 올바르지 않아요.");
    } else {
      field += symbol;
    }
  }
  if (quoted) throw new Error("닫히지 않은 CSV 따옴표가 있어요.");
  if (row.length || field || closed) rows.push([...row, field]);
  return rows;
}

export function parseInBodyCsv(text: string): {
  records: InBodyMeasurement[];
  errors: { row: number; message: string }[];
} {
  const [header, ...rows] = csvRows(text.replace(/^\uFEFF/, ""));
  const headers = (header ?? []).map((value) => value.trim().normalize("NFC"));
  const dateIndex = headers.indexOf("날짜");
  const deviceIndex = headers.indexOf("측정장비");
  const metrics = (Object.keys(INBODY_CSV_HEADERS) as InBodyMetric[]).map(
    (metric) => ({ metric, index: headers.indexOf(INBODY_CSV_HEADERS[metric]) }),
  );
  if (dateIndex < 0 || metrics.every(({ index }) => index < 0)) {
    throw new Error("날짜와 측정 항목 헤더가 있는 InBody CSV를 선택해 주세요.");
  }

  const records: InBodyMeasurement[] = [];
  const errors: { row: number; message: string }[] = [];
  rows.forEach((row, index) => {
    if (row.every((value) => value.trim() === "")) return;
    const measuredAt = parseInBodyKstTimestamp(row[dateIndex]?.trim() ?? "");
    if (!measuredAt || row.length !== headers.length) {
      errors.push({ row: index + 2, message: "날짜 또는 열 개수가 올바르지 않아요." });
      return;
    }
    const device = row[deviceIndex]?.trim();
    const values = {} as Record<InBodyMetric, number | null>;
    const invalid: string[] = [];
    for (const { metric, index } of metrics) {
      const raw = row[index]?.trim();
      if (!raw || raw === "-") {
        values[metric] = null;
        continue;
      }
      const value = Number(raw);
      if (!/^\d+(?:\.\d+)?$/.test(raw) || !Number.isFinite(value) ||
          (metric === "bodyFatPercent" && value > 100)) {
        invalid.push(INBODY_CSV_HEADERS[metric]);
      }
      values[metric] = value;
    }
    if (device && device.length > 200) invalid.push("측정장비");
    if (invalid.length) {
      errors.push({ row: index + 2, message: "값을 확인해 주세요. " + invalid.join(", ") });
      return;
    }
    records.push({ measuredAt, device: !device || device === "-" ? null : device, ...values });
  });
  return { records, errors };
}
