"use client";

import { type ComponentProps } from "react";
import { ControlInput } from "@/components/ui/controls";

type Props = Pick<ComponentProps<"input">, "ref" | "id" | "name" | "autoFocus" | "disabled" | "aria-invalid" | "aria-describedby"> & {
  value: string;
  onValueChange: (value: string) => void;
};

/** Six visual cells, one native text input: keyboard, paste and OS autofill. */
export function VerificationCodeInput({ value, onValueChange, ...props }: Props) {
  return (
    <span className="group relative block">
      <ControlInput
        {...props}
        type="text"
        name={props.name ?? "code"}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCapitalize="none"
        spellCheck={false}
        pattern="[0-9]{6}"
        maxLength={6}
        required
        value={value}
        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-[0.02] forced-colors:opacity-100"
        onChange={event => onValueChange(event.currentTarget.value.replace(/\D/g, "").slice(0, 6))}
        onPaste={event => {
          const digits = event.clipboardData.getData("text").replace(/\D/g, "");
          if (!digits) return;
          event.preventDefault();
          if (digits.length >= 6) {
            onValueChange(digits.slice(0, 6));
            return;
          }
          const start = event.currentTarget.selectionStart ?? value.length;
          const end = event.currentTarget.selectionEnd ?? start;
          onValueChange((value.slice(0, start) + digits + value.slice(end)).slice(0, 6));
        }}
      />
      <span aria-hidden="true" className="grid grid-cols-6 gap-1.5 rounded-app-lg group-focus-within:ring-2 group-focus-within:ring-app-brand group-focus-within:ring-offset-2 sm:gap-2 forced-colors:invisible">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={"flex h-12 min-w-0 items-center justify-center rounded-app-lg border bg-app-surface font-mono text-xl font-semibold tabular-nums text-app-ink sm:h-14 " + (props["aria-invalid"] ? "border-app-danger" : index === value.length ? "border-app-brand" : "border-app-line-strong")}>
            {value[index] ?? <span className="text-app-ink-muted">·</span>}
          </span>
        ))}
      </span>
    </span>
  );
}
