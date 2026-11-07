"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import {
  formatBrazilianPhone,
  isValidBrazilianPhone,
} from "@/lib/phone";

type Props = Omit<
  ComponentProps<"input">,
  "type" | "inputMode" | "onChange" | "value"
> & {
  onChange: (value: string) => void;
  value: string;
};

const invalidPhoneMessage = "Informe um telefone válido com DDD.";

export function BrazilianPhoneInput({
  onChange,
  value,
  ...inputProps
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const formattedValue = formatBrazilianPhone(value);

  useEffect(() => {
    inputRef.current?.setCustomValidity(
      formattedValue && !isValidBrazilianPhone(formattedValue)
        ? invalidPhoneMessage
        : "",
    );
  }, [formattedValue]);

  return (
    <input
      {...inputProps}
      inputMode="numeric"
      onChange={(event) => {
        const formatted = formatBrazilianPhone(event.currentTarget.value);
        event.currentTarget.setCustomValidity(
          formatted && !isValidBrazilianPhone(formatted)
            ? invalidPhoneMessage
            : "",
        );
        onChange(formatted);
      }}
      ref={inputRef}
      type="tel"
      value={formattedValue}
    />
  );
}
