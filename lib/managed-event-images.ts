import type { ClientSession } from "mongoose";
import type { ImageOwner } from "@/lib/event-image-upload";
import { managedEventImage } from "@/lib/cloudinary-upload-policy";

export class ImageOwnershipError extends Error {
  constructor() { super("A imagem não está disponível para esta conta. Envie uma nova imagem pelo estúdio."); }
}

function imageUrls(value: unknown): string[] {
  const urls = new Set<string>();
  function read(item: unknown, depth: number) {
    if (depth > 30) throw new ImageOwnershipError();
    if (typeof item === "string") {
      // Recognize encoded/transform variants too, so they cannot bypass a receipt lookup.
      if (item.includes("res.cloudinary.com/") && /conviteplus(?:\/|%2f)events(?:\/|%2f)(?:organization|admin)(?:\/|%2f)/i.test(item)) urls.add(item);
    } else if (Array.isArray(item)) item.forEach(child => read(child, depth + 1));
    else if (item && typeof item === "object") Object.values(item).forEach(child => read(child, depth + 1));
  }
  read(value, 0);
  if (urls.size > 150) throw new ImageOwnershipError();
  return [...urls];
}

/** Bind new managed assets to the event in the same transaction as its data. */
export async function claimEventImages(value: unknown, owner: ImageOwner, eventId: string, session: ClientSession) {
  const urls = imageUrls(value);
  if (!urls.length) return;
  const { default: Images } = await import("@/models/ManagedImageDB");
  for (const url of urls) {
    const asset = managedEventImage(url);
    if (!asset) throw new ImageOwnershipError();
    const result = await Images.updateOne({
      cloudName: asset.cloudName, publicId: asset.publicId, url: asset.url, state: "active",
      $or: [{ ownerType: owner.type, ownerId: owner.id }, { eventIds: eventId }],
    }, { $addToSet: { eventIds: eventId } }, { session });
    if (result.matchedCount !== 1) throw new ImageOwnershipError();
  }
}
