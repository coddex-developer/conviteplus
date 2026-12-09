import { createHash, randomUUID } from "node:crypto";
import type { ClientSession } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { managedProfilePhoto, deleteProfilePhoto } from "@/lib/profile-photo";
import PrivacyAssetDeletionDB from "@/models/PrivacyAssetDeletionDB";

/** Enqueue in the same transaction as account deletion; no remote calls here. */
export async function enqueueProfilePhotoCleanup(userId: string, url: unknown, session: ClientSession) {
  if (!managedProfilePhoto(url, userId) || typeof url !== "string") return;
  const key = createHash("sha256").update(userId + "\0" + url).digest("hex");
  await PrivacyAssetDeletionDB.updateOne({ _id: key }, { $setOnInsert: { userId, url, state: "queued", nextAttemptAt: new Date() } }, { upsert: true, session });
}

/** Leased, retryable cleanup. Provider errors never include a URL or credential in logs. */
export async function processPrivacyAssetCleanup(limit = 5) {
  await dbConnect();
  let processed = 0;
  for (let index = 0; index < Math.min(10, Math.max(1, limit)); index++) {
    const now = new Date(), claimToken = randomUUID();
    const row = await PrivacyAssetDeletionDB.findOneAndUpdate({
      nextAttemptAt: { $lte: now },
      $or: [{ state: "queued" }, { state: "processing", leaseUntil: { $lte: now } }],
    }, { $set: { state: "processing", claimToken, leaseUntil: new Date(now.getTime() + 60_000) }, $inc: { attempts: 1 } }, { new: true }).lean();
    if (!row) break;
    try {
      if (!row.userId || !managedProfilePhoto(row.url, String(row.userId))) throw new Error("INVALID_OWNERSHIP");
      await deleteProfilePhoto(String(row.userId), row.url);
      await PrivacyAssetDeletionDB.updateOne({ _id: row._id, claimToken }, {
        $set: { state: "done", url: "", userId: null, claimToken: null, leaseUntil: null, expiresAt: new Date(Date.now() + 30 * 86400_000) },
      });
      processed++;
    } catch {
      await PrivacyAssetDeletionDB.updateOne({ _id: row._id, claimToken }, {
        $set: { state: "queued", claimToken: null, leaseUntil: null, nextAttemptAt: new Date(Date.now() + Math.min(86400_000, 60_000 * 2 ** Math.min(row.attempts ?? 1, 10))) },
      });
    }
  }
  return { processed };
}
