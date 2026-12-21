import type {InBodyRecord} from "@poo-diary/shared";
import {
  INBODY_PRIMARY_METRICS,
  inBodyTime,
  inBodyValue,
} from "@/lib/inbodyDisplay";

export function InBodySummary({records}: {records: InBodyRecord[]}) {
  return (
    <div className="space-y-2">
      {records.map((record) => (
        <div
          key={record.id}
          className="rounded-xl bg-inbody-50 px-3 py-2.5 text-xs text-inbody-900"
        >
          <div className="mb-1 flex justify-between gap-2">
            <span className="font-bold">⚖️ 인바디</span>
            <time dateTime={record.measuredAt}>
              {inBodyTime(record.measuredAt)}
            </time>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {INBODY_PRIMARY_METRICS.slice(0, 3).map(({key, label, unit}) => (
              <span key={key}>
                {label} <b>{inBodyValue(record[key], unit)}</b>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
