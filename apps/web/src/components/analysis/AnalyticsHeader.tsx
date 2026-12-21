import type {ReactNode} from "react";

export function AnalyticsHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex items-end justify-between gap-3 pb-4 pt-10">
      <div>
        <p className="mb-1 text-xs font-medium uppercase tracking-widest text-amber-500">
          Analytics
        </p>
        <h1 className="text-3xl font-black text-amber-900">{title}</h1>
      </div>
      {action && <div>{action}</div>}
    </header>
  );
}
