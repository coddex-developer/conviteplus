import * as React from "react";
import { cn } from "cn";

type StatProps = {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
};

export function Stat({ label, value, hint, icon, className }: StatProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-[1.25rem] border border-app-line bg-app-surface p-4 shadow-app-xs",
        className
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-app-ink-muted uppercase">
          {label}
        </p>
        {icon ? <span className="text-app-brand">{icon}</span> : null}
      </div>
      <p className="font-heading text-2xl leading-none font-semibold tracking-tight text-app-ink">
        {value}
      </p>
      {hint ? <p className="text-xs text-app-ink-muted">{hint}</p> : null}
    </div>
  );
}
