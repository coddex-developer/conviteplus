import { createRemoteJWKSet, jwtVerify } from "jose";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import dbConnect from "@/lib/mongodb";
import GoogleOneTapChallengeDB from "@/models/GoogleOneTapChallengeDB";

export const ORGANIZER_GOOGLE_NONCE = "conviteplus_organizer_google_nonce";
export const nonceCookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge: 600 };
const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const validNonce = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
const nonceHash = (nonce: string) => createHash("sha256").update(nonce).digest("hex");

export async function createOrganizerGoogleChallenge(clientId: string, origin: string) {
  const nonce = randomBytes(32).toString("base64url");
  await dbConnect();
  await GoogleOneTapChallengeDB.create({ nonceHash: nonceHash(nonce), clientId, origin, expiresAt: new Date(Date.now()+600000) });
  return nonce;
}

export async function verifyOrganizerGoogleToken(credential: string, clientId: string, origin: string, nonce: string | undefined) {
  if (!validNonce(nonce)) throw new Error("Expired challenge");
  const { payload } = await jwtVerify(credential, keys, {
    algorithms: ["RS256"], audience: clientId, issuer: ["accounts.google.com", "https://accounts.google.com"], maxTokenAge: "10m", requiredClaims: ["exp", "sub", "nonce"],
  });
  if (!validNonce(payload.nonce) || !timingSafeEqual(Buffer.from(nonce), Buffer.from(payload.nonce))) throw new Error("Invalid challenge");
  if (payload.azp !== undefined && payload.azp !== clientId) throw new Error("Invalid authorized party");
  await dbConnect();
  const used = await GoogleOneTapChallengeDB.findOneAndDelete({ nonceHash: nonceHash(nonce), clientId, origin, expiresAt: { $gt: new Date() } });
  if (!used) throw new Error("Expired challenge");
  return payload;
}
