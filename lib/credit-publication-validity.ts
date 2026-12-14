/** A new prepaid publication has exactly 30 elapsed days, regardless of timezone. */
export const CREDIT_PUBLICATION_DAYS = 30;
export const CREDIT_PUBLICATION_MS = CREDIT_PUBLICATION_DAYS * 86_400_000;

export function creditPublicationExpiry(activatedAt: Date) {
  return new Date(activatedAt.getTime() + CREDIT_PUBLICATION_MS);
}

/** A null date belongs to a legacy grant sold under the old no-expiry policy. */
export function creditPublicationWithinValidity(validUntil: Date | string | null | undefined, now = Date.now()) {
  if (validUntil == null) return true;
  return new Date(validUntil).getTime() > now;
}
