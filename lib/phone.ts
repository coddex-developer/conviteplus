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


// Organizer support is a Brazilian mobile number, not a landline.
export function isValidBrazilianMobile(phone: string) {
  if (!/^[\d\s()+-]+$/.test(phone)) return false;
  const digits = normalizePhone(phone);
  return /^[1-9]\d9\d{8}$/.test(digits) && isValidBrazilianPhone(digits);
}

export const OrganizerMobileSchema = z.string().trim().refine(isValidBrazilianMobile, {
  error: "Informe um celular válido com DDD, no formato (99) 9 9999-9999.",
}).transform(normalizePhone);

export function formatBrazilianMobile(phone: string) {
  const digits = normalizePhone(phone).slice(0, 11);
  if (digits.length <= 2) return digits;
  const subscriber = digits.slice(2);
  return `(${digits.slice(0, 2)}) ${subscriber.slice(0, 1)}${subscriber.length > 1 ? " " + subscriber.slice(1, 5) : ""}${subscriber.length > 5 ? "-" + subscriber.slice(5) : ""}`;
}

export function organizerWhatsAppUrl(phone: string | null | undefined) {
  return phone && isValidBrazilianMobile(phone) ? `https://wa.me/55${normalizePhone(phone)}` : null;
}
