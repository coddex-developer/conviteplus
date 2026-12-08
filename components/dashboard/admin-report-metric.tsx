import type { ReactNode } from "react";

export function Metric({ title, value, icon, children }: {
  title: string; value: ReactNode; icon: ReactNode; children: ReactNode;
}) {
  return (
    <article className="flex min-w-0 items-start gap-3 rounded-xl border border-app-line bg-app-surface p-4 shadow-app-sm">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-app-brand-soft text-app-brand-ink">
          {icon}
        </span>
      <div className="min-w-0 space-y-1">
        <h2 className="text-xs leading-tight font-medium text-app-ink">{title}</h2>
        <p className="font-heading text-xl leading-tight font-bold tracking-tight break-words tabular-nums">{value}</p>
        <div className="text-xs leading-5 text-app-ink-muted">{children}</div>
      </div>
    </article>
  );
}
