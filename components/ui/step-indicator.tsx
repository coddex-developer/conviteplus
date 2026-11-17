"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "cn";

export type StepIndicatorItem<Id extends number | string = number> = {
  id: Id;
  title: string;
  description?: string;
};

type StepIndicatorProps<Id extends number | string> = {
  steps: readonly StepIndicatorItem<Id>[];
  current: Id;
  onStepSelect?: (id: Id) => void;
  isStepDisabled?: (id: Id) => boolean;
  showCaption?: boolean;
  ariaLabel?: string;
  className?: string;
};

/**
 * Indicador horizontal de etapas no estilo linha do tempo: círculos numerados
 * ligados por um trilho, com a etapa atual destacada e uma etiqueta flutuante
 * acima dela. Reutilizável em qualquer fluxo com passos (número ou string).
 */
export function StepIndicator<Id extends number | string>({
  steps,
  current,
  onStepSelect,
  isStepDisabled,
  showCaption = true,
  ariaLabel = "Etapas",
  className,
}: StepIndicatorProps<Id>) {
  if (steps.length === 0) return null;

  const currentIndex = Math.max(
    0,
    steps.findIndex((step) => step.id === current),
  );
  const currentStep = steps[currentIndex];

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "rounded-app-2xl border border-app-line bg-app-surface px-4 pt-11 pb-5 shadow-app-xs sm:px-6",
        className,
      )}
    >
      <ol className="flex items-center">
        {steps.map((step, index) => {
          const state =
            index < currentIndex
              ? "done"
              : index === currentIndex
                ? "current"
                : "upcoming";
          const disabled = isStepDisabled?.(step.id) ?? false;
          const interactive =
            Boolean(onStepSelect) && !disabled && state !== "current";

          return (
            <li
              key={String(step.id)}
              className={cn("flex items-center", index > 0 && "flex-1")}
            >
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "mx-1.5 h-[3px] flex-1 rounded-full transition-colors",
                    state === "upcoming" ? "bg-app-line-strong" : "bg-app-brand",
                  )}
                />
              ) : null}
              <button
                aria-current={state === "current" ? "step" : undefined}
                aria-label={`Etapa ${index + 1} de ${steps.length}: ${
                  step.title
                }${state === "done" ? " (concluída)" : ""}`}
                className={cn(
                  "group relative flex shrink-0 items-center justify-center rounded-full outline-none transition focus-visible:ring-4 focus-visible:ring-app-brand/25",
                  interactive ? "cursor-pointer" : "cursor-default",
                )}
                disabled={disabled || !onStepSelect}
                onClick={() => {
                  if (state === "current") return;
                  onStepSelect?.(step.id);
                }}
                type="button"
              >
                <span
                  className={cn(
                    "flex size-11 items-center justify-center rounded-full border-2 text-sm font-semibold transition",
                    state === "upcoming"
                      ? "border-app-line-strong bg-app-surface-muted text-app-ink-muted"
                      : "border-app-brand bg-app-brand text-app-brand-fg shadow-app-sm",
                    state === "current" ? "ring-4 ring-app-brand/15" : "",
                    interactive
                      ? "group-hover:border-app-brand group-hover:text-app-brand-ink"
                      : "",
                  )}
                >
                  {state === "done" ? (
                    <Check aria-hidden="true" className="size-5" />
                  ) : (
                    index + 1
                  )}
                </span>
                {state === "current" ? (
                  <span className="absolute -top-9 rounded-app-md border border-app-line bg-app-surface-muted px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-app-brand-ink shadow-app-xs">
                    Etapa {index + 1}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
      {showCaption && currentStep ? (
        <div className="mt-4 text-center">
          <p className="text-sm font-semibold text-app-ink">
            {currentStep.title}
          </p>
          {currentStep.description ? (
            <p className="mt-0.5 text-xs leading-5 text-app-ink-muted">
              {currentStep.description}
            </p>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}
