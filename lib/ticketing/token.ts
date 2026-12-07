import { createHash, randomBytes } from "node:crypto";
import { isTicketTokenFormat, TICKET_TOKEN_PREFIX } from "./token-format";

/** Versioned opaque credential with 232 bits of entropy; never embeds personal data. */
export function createTicketToken(): string {
  return TICKET_TOKEN_PREFIX + randomBytes(29).toString("base64url");
}
export function isTicketToken(value: unknown): value is string {
  return isTicketTokenFormat(value);
}
export function hashTicketToken(token: string): string {
  if (!isTicketToken(token)) throw new Error("Invalid ticket credential");
  return createHash("sha256").update(token, "ascii").digest("hex");
}
