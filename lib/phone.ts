import * as z from "zod";
import { isValidPhoneNumber } from "libphonenumber-js/max";

export const PhoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine(isValidBrazilianPhone, {
    error: "Informe um telefone válido com DDD",
  });

export function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
    ? digits.slice(2)
    : digits;
}

export function isValidBrazilianPhone(phone: string) {
  return isValidPhoneNumber(normalizePhone(phone), "BR");
}

export function formatBrazilianPhone(phone: string) {
  const digits = normalizePhone(phone).slice(0, 11);
  if (digits.length <= 2) return digits;

  const areaCode = digits.slice(0, 2);
  const subscriber = digits.slice(2);
  const prefixLength = subscriber.startsWith("9") ? 5 : 4;
  const prefix = subscriber.slice(0, prefixLength);
  const suffix = subscriber.slice(prefixLength);

  return `(${areaCode}) ${prefix}${suffix ? `-${suffix}` : ""}`;
}
