// Shared format check; this is not proof of issuance. Only the server can authorize entry.
export const TICKET_TOKEN_TTL_MS = 5 * 60_000;
export const TICKET_TOKEN_PREFIX = "CP1_";
export function isTicketTokenFormat(value: unknown): value is string {
  // 29 random bytes encoded as 39 canonical base64url characters.
  return typeof value === "string" && value.length === 43 && /^CP1_[A-Za-z0-9_-]{38}[AEIMQUYcgkosw048]$/.test(value);
}
