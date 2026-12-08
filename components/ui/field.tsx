import { ControlInput, ControlTextarea, ControlSelect } from "./controls";
import * as React from "react";
import { cn } from "cn";

const controlBase =
  "w-full rounded-app-xl border border-app-line-strong bg-app-surface px-4 py-2.5 text-sm text-app-ink shadow-app-xs outline-none transition placeholder:text-app-ink-muted/70 focus:border-app-brand focus:ring-4 focus:ring-app-brand/10 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-app-danger aria-invalid:ring-2 aria-invalid:ring-app-danger/25";

type FieldProps = {
  label: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
};

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label
        className="flex items-center gap-1 text-sm font-medium text-app-ink"
        htmlFor={htmlFor}
      >
        {label}
        {required ? (
          <span aria-hidden="true" className="text-app-danger">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-app-danger-ink">{error}</p>
      ) : hint ? (
        <p className="text-xs text-app-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <ControlInput className={cn(controlBase, "h-10", className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return (
    <ControlTextarea
      className={cn(controlBase, "min-h-24 resize-y", className)}
      {...props}
    />
  );
}

export function Select({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <ControlSelect className={cn(controlBase, "h-10 pr-8", className)} {...props} />
  );
}
