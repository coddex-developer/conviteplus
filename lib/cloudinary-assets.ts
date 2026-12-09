import { getCloudinaryCredentials } from "@/lib/admin-settings";
import { createHash } from "node:crypto";
import { managedEventImage } from "@/lib/cloudinary-upload-policy";

/**
 * Called only after the event deletion commits. Legacy URLs have no ownership
 * receipt and are deliberately retained; a public URL is never deletion authority.
 */
export async function deleteManagedCloudinaryImage(imageUrl: string, deletedEventIds: string[] = []) {
  const asset = managedEventImage(imageUrl);
  if (!asset || !deletedEventIds.length || deletedEventIds.some(id => !/^[a-f0-9]{24}$/i.test(id))) return;
  const [{ default: Images }, { default: Events }, { default: Gifts }] = await Promise.all([
    import("@/models/ManagedImageDB"), import("@/models/EventDB"), import("@/models/GiftItemDB"),
  ]);
  // A caller cannot destroy a live event image, including when its transaction rolled back.
  if (await Events.exists({ _id: { $in: deletedEventIds } })) return;
  const receipt = await Images.findOneAndUpdate({
    cloudName: asset.cloudName, publicId: asset.publicId, url: asset.url,
    state: "active", eventIds: { $in: deletedEventIds },
  }, { $pull: { eventIds: { $in: deletedEventIds } } }, { new: true }).lean();
  if (!receipt || receipt.eventIds.length || await Events.exists({ image: asset.url }) || await Gifts.exists({ image: asset.url })) return;
  // Claims use the same receipt. This transition blocks new references while deletion runs.
  const reserved = await Images.updateOne({ _id: receipt._id, state: "active", eventIds: { $size: 0 } }, { $set: { state: "deleting" } });
  if (!reserved.modifiedCount) return;
  try {
    const credentials = await getCloudinaryCredentials();
    if (!credentials.cloudName || !credentials.apiKey || !credentials.apiSecret || credentials.cloudName !== asset.cloudName) throw new Error("IMAGE_SERVICE_UNAVAILABLE");
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHash("sha256").update("invalidate=true&public_id=" + asset.publicId + "&timestamp=" + timestamp + credentials.apiSecret).digest("hex");
    const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(asset.cloudName) + "/image/destroy", {
      method: "POST", body: new URLSearchParams({ api_key: credentials.apiKey, public_id: asset.publicId, invalidate: "true", timestamp, signature }),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000),
    });
    const result = await response.json() as { result?: string };
    if (!response.ok || !["ok", "not found"].includes(result.result ?? "")) throw new Error("IMAGE_DELETE_FAILED");
    await Images.updateOne({ _id: receipt._id, state: "deleting" }, { $set: { state: "deleted" } });
  } catch {
    // Keep a failed cleanup retryable without exposing provider credentials or responses.
    await Images.updateOne({ _id: receipt._id, state: "deleting" }, { $set: { state: "active" } });
    throw new Error("Não foi possível concluir a limpeza da imagem.");
  }
}
