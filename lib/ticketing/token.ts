import { createHash, randomBytes } from "node:crypto";

/** Opaque bearer credential; never include participant information in QR codes. */
export function createTicketToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isTicketToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value)
    && Buffer.from(value, "base64url").toString("base64url") === value;
}

export function hashTicketToken(token: string): string {
  if (!isTicketToken(token)) throw new Error("Invalid ticket credential");
  return createHash("sha256").update(token, "ascii").digest("hex");
}
