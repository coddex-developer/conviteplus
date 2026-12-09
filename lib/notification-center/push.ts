import { createECDH, createHash, ECDH } from "node:crypto";
import { generateVAPIDKeys, type PushSubscription, type VapidDetails } from "web-push";
import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import { decryptAdminSecret, encryptAdminSecret } from "@/lib/admin-settings";
import { resolveBrandOrigin } from "@/lib/email-brand";
import NotificationPushConfigDB from "@/models/NotificationPushConfigDB";
import NotificationPushSubscriptionDB from "@/models/NotificationPushSubscriptionDB";
import { RouteError } from "@/shared/http/route";
import type { NotificationPrincipal } from "./auth";
import type { NotificationPushStatus } from "./preferences-types";
import { enablePushChannel, principalFields } from "./preferences";

/** The request never supplies a destination outside these browser push services. */
export function isAllowedPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.hash || url.port || url.pathname === "/") return false;
    const host = url.hostname;
    return host === "fcm.googleapis.com"
      || host === "updates.push.services.mozilla.com"
      || host.endsWith(".push.services.mozilla.com")
      || host.endsWith(".push.apple.com")
      || host.endsWith(".notify.windows.com");
  } catch { return false; }
}

function validKey(value: string, bytes: number, curve = false) {
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(value)) return false;
  const data = Buffer.from(value, "base64url");
  if (data.length !== bytes) return false;
  if (!curve) return true;
  try { ECDH.convertKey(data, "prime256v1"); return data[0] === 4; } catch { return false; }
}

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().max(2048).refine(isAllowedPushEndpoint),
  keys: z.object({
    p256dh: z.string().max(90).refine((value) => validKey(value, 65, true)),
    auth: z.string().max(26).refine((value) => validKey(value, 16)),
  }).strict(),
  expirationTime: z.number().int().positive().nullable().optional(),
}).strict();

export function subscriptionHash(endpoint: string) { return createHash("sha256").update(endpoint).digest("hex"); }

function encryptionConfigured() {
  const secret = process.env.SETTINGS_ENCRYPTION_KEY;
  return Boolean(secret && Buffer.byteLength(secret) >= 32 && secret !== process.env.JWT_SECRET);
}

function validVapid(config: VapidDetails): boolean {
  try {
    const subject = new URL(config.subject);
    if (subject.protocol !== "https:" && !(subject.protocol === "mailto:" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject.pathname))) return false;
    if (!validKey(config.publicKey, 65, true) || !validKey(config.privateKey, 32)) return false;
    const key = createECDH("prime256v1"); key.setPrivateKey(Buffer.from(config.privateKey, "base64url"));
    return key.getPublicKey().equals(Buffer.from(config.publicKey, "base64url"));
  } catch { return false; }
}

async function trustedSubject() {
  const explicit = process.env.WEB_PUSH_VAPID_SUBJECT;
  if (explicit) {
    try {
      const url = new URL(explicit);
      if (url.protocol === "mailto:" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url.pathname)) return explicit;
      if (url.protocol === "https:" && !url.username && !url.password) return url.origin;
    } catch { /* Invalid deployment setting: remain unavailable. */ }
    return null;
  }
  const origin = await resolveBrandOrigin();
  return origin?.startsWith("https://") ? origin : null;
}

/** Read-only unless the user explicitly requested preparation. Keys are never generated on GET. */
export async function getVapidConfiguration(prepare = false): Promise<VapidDetails | null> {
  if (!encryptionConfigured()) return null;
  const publicKey = process.env.WEB_PUSH_VAPID_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_VAPID_PRIVATE_KEY;
  if (publicKey || privateKey) {
    const config = { publicKey: publicKey ?? "", privateKey: privateKey ?? "", subject: await trustedSubject() ?? "" };
    return validVapid(config) ? config : null;
  }
  await dbConnect();
  let stored = await NotificationPushConfigDB.findOne({ key: "primary" }).select("+privateKeyEncrypted").lean();
  if (!stored && prepare) {
    const subject = await trustedSubject();
    if (!subject) return null;
    const keys = generateVAPIDKeys();
    await NotificationPushConfigDB.init();
    try {
      stored = await NotificationPushConfigDB.findOneAndUpdate({ key: "primary" }, {
        $setOnInsert: { publicKey: keys.publicKey, privateKeyEncrypted: encryptAdminSecret(keys.privateKey), subject },
      }, { upsert: true, new: true, runValidators: true }).select("+privateKeyEncrypted").lean();
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
      stored = await NotificationPushConfigDB.findOne({ key: "primary" }).select("+privateKeyEncrypted").lean();
    }
  }
  if (!stored) return null;
  try {
    const config = { subject: String(stored.subject), publicKey: String(stored.publicKey), privateKey: decryptAdminSecret(stored.privateKeyEncrypted) ?? "" };
    return validVapid(config) ? config : null;
  } catch { return null; }
}

export async function getPushStatus(principal: NotificationPrincipal): Promise<NotificationPushStatus> {
  await dbConnect();
  const [config, count] = await Promise.all([
    getVapidConfiguration(),
    NotificationPushSubscriptionDB.countDocuments({ recipientKey: principal.recipientKey, disabledAt: null, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }),
  ]);
  // An existing but undecryptable record must not be silently replaced with another key pair.
  const canInitialize = !config && encryptionConfigured()
    && !process.env.WEB_PUSH_VAPID_PUBLIC_KEY && !process.env.WEB_PUSH_VAPID_PRIVATE_KEY
    && Boolean(await trustedSubject())
    && !await NotificationPushConfigDB.exists({ key: "primary" });
  return { available: Boolean(config || canInitialize), publicKey: config?.publicKey ?? null, deviceCount: count };
}

export async function preparePush(principal: NotificationPrincipal) {
  if (!await getVapidConfiguration(true)) throw new RouteError("UNAVAILABLE");
  return getPushStatus(principal);
}

export async function savePushSubscription(principal: NotificationPrincipal, subscription: PushSubscription, deviceName?: string) {
  if (!await getVapidConfiguration()) throw new RouteError("UNAVAILABLE");
  const now = new Date();
  if (subscription.expirationTime && (subscription.expirationTime <= now.getTime() || subscription.expirationTime > 8_640_000_000_000_000)) throw new RouteError("INVALID_BODY");
  await dbConnect();
  await NotificationPushSubscriptionDB.init();
  const endpointHash = subscriptionHash(subscription.endpoint);
  const existing = await NotificationPushSubscriptionDB.findOne({ endpointHash }).select("recipientKey disabledAt").lean();
  if (existing?.recipientKey !== principal.recipientKey && await NotificationPushSubscriptionDB.countDocuments({ recipientKey: principal.recipientKey }) >= 10) throw new RouteError("CONFLICT");
  const fresh = existing?.recipientKey !== principal.recipientKey || existing?.disabledAt;
  await NotificationPushSubscriptionDB.findOneAndUpdate({ endpointHash }, {
    $set: {
      ...principalFields(principal), subscriptionEncrypted: encryptAdminSecret(JSON.stringify(subscription)),
      deviceName: deviceName?.trim() || "Navegador", disabledAt: null, errorCode: null, failureCount: 0,
      expiresAt: subscription.expirationTime ? new Date(subscription.expirationTime) : null,
      ...(fresh ? { enabledAt: now, cursorAt: now, nextAttemptAt: now, leaseUntil: null, claimToken: null, sendStartedAt: null } : {}),
    },
  }, { upsert: true, new: true, runValidators: true });
  await enablePushChannel(principal);
  return getPushStatus(principal);
}

export async function removePushSubscription(principal: NotificationPrincipal, endpoint: string) {
  await dbConnect();
  const result = await NotificationPushSubscriptionDB.deleteOne({ recipientKey: principal.recipientKey, endpointHash: subscriptionHash(endpoint) });
  return { removed: result.deletedCount === 1, status: await getPushStatus(principal) };
}

export function decryptPushSubscription(value: string): PushSubscription | null {
  try {
    const parsed = pushSubscriptionSchema.safeParse(JSON.parse(decryptAdminSecret(value) ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}
