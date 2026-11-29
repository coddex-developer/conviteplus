import { createHmac, timingSafeEqual } from "node:crypto";

export function oauthTestProof(revision: string, state: string, startedAt: number) {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error("OAuth indisponível.");
  return createHmac("sha256", secret).update(`oauth-test:${revision}:${state}:${startedAt}`).digest("hex");
}

export function validOAuthTestProof(revision: string, state: string, proof: string | undefined, now = Date.now()) {
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(proof ?? "");
  if (!match) return false;
  const startedAt = Number(match[1]);
  if (startedAt > now || now - startedAt > 10 * 60 * 1000) return false;
  return timingSafeEqual(Buffer.from(match[2], "hex"), Buffer.from(oauthTestProof(revision, state, startedAt), "hex"));
}
