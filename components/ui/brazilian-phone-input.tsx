"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import {
  formatBrazilianPhone,
  formatBrazilianMobile,
  isValidBrazilianMobile,
  isValidBrazilianPhone,
} from "@/lib/phone";

type Props = Omit<
  ComponentProps<"input">,
  "type" | "inputMode" | "onChange" | "value"
> & {
  onChange: (value: string) => void;
  value: string;
  mobileOnly?: boolean;
};

const invalidPhoneMessage = "Informe um telefone válido com DDD.";

export function BrazilianPhoneInput({
  onChange,
  value,
  mobileOnly = false,
  ...inputProps
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const format = mobileOnly ? formatBrazilianMobile : formatBrazilianPhone;
  const validate = mobileOnly ? isValidBrazilianMobile : isValidBrazilianPhone;
  const message = mobileOnly ? "Informe um celular válido com DDD: (99) 9 9999-9999." : invalidPhoneMessage;
  const formattedValue = format(value);

  useEffect(() => {
    inputRef.current?.setCustomValidity(
      formattedValue && !validate(formattedValue)
        ? message
        : "",
    );
  }, [formattedValue, validate, message]);

  return (
    <input
      {...inputProps}
      inputMode="numeric"
      onChange={(event) => {
        const formatted = format(event.currentTarget.value);
        event.currentTarget.setCustomValidity(
          formatted && !validate(formatted)
            ? message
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
