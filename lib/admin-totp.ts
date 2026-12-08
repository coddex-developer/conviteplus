import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32(bytes: Uint8Array) {
  let value = 0, bits = 0, result = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { bits -= 5; result += ALPHABET[(value >>> bits) & 31]; }
  }
  if (bits) result += ALPHABET[(value << (5 - bits)) & 31];
  return result;
}

function decodeBase32(secret: string) {
  if (!/^[A-Z2-7]{32}$/.test(secret)) throw new Error("Invalid TOTP key");
  let value = 0, bits = 0;
  const output: number[] = [];
  for (const char of secret) {
    value = (value << 5) | ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) { bits -= 8; output.push((value >>> bits) & 255); }
  }
  return Buffer.from(output);
}

/** RFC 6238 / RFC 4226, SHA-1, 30 seconds. Eight digits are exposed for RFC vectors only. */
export function totpAtStep(secret: string, step: number, digits: 6 | 8 = 6) {
  if (!Number.isSafeInteger(step) || step < 0) throw new Error("Invalid TOTP step");
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", decodeBase32(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % (10 ** digits)).toString().padStart(digits, "0");
}

export function verifiedTotpStep(secret: string, code: string, now = Date.now()) {
  if (!/^\d{6}$/.test(code) || !Number.isFinite(now) || now < 30_000) return null;
  const current = Math.floor(now / 30_000);
  let matched: number | null = null;
  for (const step of [current - 1, current, current + 1]) {
    if (timingSafeEqual(Buffer.from(totpAtStep(secret, step)), Buffer.from(code))) matched = step;
  }
  return matched;
}

type TotpPurpose = "admin" | "organizer-financial";

export function recoveryCodeHash(subjectId: string, code: string, purpose: TotpPurpose = "admin") {
  const normalized = code.replace(/-/g, "").toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(normalized)) return null;
  return createHash("sha256").update(`conviteplus:${purpose}-recovery:v1\0`).update(subjectId).update("\0").update(normalized).digest("hex");
}

export function newTotpEnrollment(subjectId: string, login: string, purpose: TotpPurpose = "admin") {
  const secret = encodeBase32(randomBytes(20));
  const recoveryCodes = Array.from({ length: 10 }, () => randomBytes(16).toString("hex").match(/.{8}/g)!.join("-"));
  const issuer = purpose === "admin" ? "ConvitePlus" : "ConvitePlus Financeiro";
  const label = encodeURIComponent(issuer + ":" + login);
  const parameters = new URLSearchParams({ secret, issuer, algorithm: "SHA1", digits: "6", period: "30" });
  return {
    secret,
    otpauthUri: `otpauth://totp/${label}?${parameters}`,
    recoveryCodes,
    recoveryHashes: recoveryCodes.map(code => recoveryCodeHash(subjectId, code, purpose)!),
  };
}
