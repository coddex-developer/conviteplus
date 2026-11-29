import * as React from "react";
import { cn } from "cn";

type EmptyStateProps = {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
};

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 rounded-[1.75rem] border border-dashed border-app-line bg-app-surface/70 px-6 py-12 text-center",
        className
      )}
    >
      {icon ? (
        <div className="flex size-12 items-center justify-center rounded-app-lg bg-app-brand-soft text-app-brand-ink">
          {icon}
        </div>
      ) : null}
      <div className="space-y-1.5">
        <p className="font-heading text-base font-semibold text-app-ink">
          {title}
        </p>
        {description ? (
          <p className="mx-auto max-w-sm text-sm leading-6 text-app-ink-muted">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
