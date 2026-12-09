import { createHash, randomUUID } from "node:crypto";
import { getCloudinaryCredentials } from "@/lib/admin-settings";
import dbConnect from "@/lib/mongodb";
import ManagedImageDB from "@/models/ManagedImageDB";
import { sanitizeImage, InvalidImageError } from "@/lib/image-sanitizer";
import { eventImageUploadParameters, validatedImageUpload } from "@/lib/cloudinary-upload-policy";

export type ImageOwner = { type: "organization" | "admin"; id: string };
export class ImageServiceUnavailableError extends Error {}

export async function uploadEventImage(request: Request, owner: ImageOwner, kind: "cover" | "rich-text", maxBytes: number) {
  if (!/^[a-f0-9]{24}$/i.test(owner.id)) throw new ImageServiceUnavailableError("Conta de imagens indisponível.");
  let form: FormData;
  try { form = await request.formData(); } catch { throw new InvalidImageError("Envie somente uma imagem."); }
  const file = form.get("file");
  if ([...form.keys()].length !== 1 || form.getAll("file").length !== 1 || !(file instanceof File) || file.size <= 0 || file.size > maxBytes) throw new InvalidImageError("Envie uma imagem dentro do limite informado.");
  // Re-encoding rejects spoofed headers, compressed bombs, SVG/HTML and trailing executable data.
  const clean = await sanitizeImage(Buffer.from(await file.arrayBuffer()), file.type, maxBytes);
  const credentials = await getCloudinaryCredentials();
  if (!credentials.cloudName || !credentials.apiKey || !credentials.apiSecret) throw new ImageServiceUnavailableError("O envio de imagens está indisponível. Tente novamente mais tarde.");
  const folder = "conviteplus/events/" + owner.type + "/" + owner.id + "/" + kind;
  const publicId = randomUUID(), timestamp = Math.floor(Date.now() / 1000);
  const parameters = eventImageUploadParameters(folder, publicId, timestamp);
  const signature = createHash("sha256").update(Object.entries(parameters).map(([key, value]) => key + "=" + value).join("&") + credentials.apiSecret).digest("hex");
  const body = new FormData();
  body.set("file", new Blob([new Uint8Array(clean.bytes)], { type: clean.mime }), "image." + clean.extension);
  for (const [key, value] of Object.entries(parameters)) body.set(key, value);
  body.set("api_key", credentials.apiKey); body.set("signature", signature);
  const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(credentials.cloudName) + "/image/upload", { method: "POST", body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30_000) });
  const result = await response.json();
  const url = validatedImageUpload(result, credentials.cloudName, folder, publicId, maxBytes);
  if (!response.ok || !url) throw new ImageServiceUnavailableError("O serviço não confirmou o armazenamento da imagem.");
  await dbConnect();
  // Returning a URL before its ownership receipt commits would permit an unowned asset to be saved.
  await ManagedImageDB.create({ cloudName: credentials.cloudName, publicId: folder + "/" + publicId, url, ownerType: owner.type, ownerId: owner.id, kind, bytes: result.bytes, state: "active", eventIds: [] });
  return url;
}
