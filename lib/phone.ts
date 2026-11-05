import * as z from "zod";

export const PhoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine((phone) => phone.length >= 10 && phone.length <= 11, {
    error: "Informe um telefone válido com DDD",
  });

export function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
    ? digits.slice(2)
    : digits;
}
