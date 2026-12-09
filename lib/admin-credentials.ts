import { createHmac } from "node:crypto";

export class AdminAuthConfigurationError extends Error {}

// Match the login schema's limits, measured in JavaScript UTF-16 code units.
export const ADMIN_USERNAME_MAX_LENGTH = 150;
export const ADMIN_PASSWORD_MAX_LENGTH = 512;

/** Invalidates pending challenges and sessions when either credential changes. */
export function adminCredentialVersion() {
  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  const key = process.env.SETTINGS_ENCRYPTION_KEY;
  if (!username || !password || !key || Buffer.byteLength(key) < 32 || key === process.env.JWT_SECRET) {
    throw new AdminAuthConfigurationError("Credenciais ou chave de autenticação administrativa ausentes");
  }
  return createHmac("sha256", key)
    .update("conviteplus:admin-credentials:v1\0")
    .update(username).update("\0").update(password).digest("hex");
}
