import { createHash, randomUUID } from "node:crypto";
import WebhookReceiptDB from "@/models/WebhookReceiptDB";

/** Call only after HMAC, resource, topic and environment validation. */
export async function withWebhookReplayProtection(
  scope: string, requestId: string, signature: string, execute: () => Promise<Response>,
) {
  const parts = Object.fromEntries(signature.split(",").map(part => part.trim().split("=")));
  const key = createHash("sha256").update(JSON.stringify([scope, requestId, parts.ts, parts.v1?.toLowerCase()])).digest("hex");
  const owner = randomUUID();
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + 60_000);
  await WebhookReceiptDB.init();
  let claimed = false;
  try {
    const receipt = await WebhookReceiptDB.findOneAndUpdate(
      { _id: key, $or: [{ state: "failed" }, { state: "processing", leaseUntil: { $lte: now } }] },
      { $set: { state: "processing", owner, leaseUntil, expiresAt: new Date(now.getTime() + 90 * 86400_000) } },
      { upsert: true, new: true, runValidators: true },
    ).select("owner").lean();
    claimed = receipt?.owner === owner;
  } catch (error) {
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
  }
  if (!claimed) {
    const current = await WebhookReceiptDB.findById(key).select("state").lean();
    return new Response(null, { status: current?.state === "processed" ? 200 : 503, headers: { "Cache-Control": "no-store", ...(current?.state !== "processed" ? { "Retry-After": "5" } : {}) } });
  }
  try {
    const response = await execute();
    await WebhookReceiptDB.updateOne({ _id: key, owner, state: "processing" }, {
      $set: { state: response.status >= 200 && response.status < 300 ? "processed" : "failed", leaseUntil: new Date() },
    });
    return response;
  } catch (error) {
    await WebhookReceiptDB.updateOne({ _id: key, owner, state: "processing" }, { $set: { state: "failed", leaseUntil: new Date() } });
    throw error;
  }
}
