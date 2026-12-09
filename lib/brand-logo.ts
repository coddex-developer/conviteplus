import { createHash, randomUUID } from "node:crypto";
import dbConnect from "@/lib/mongodb";
import { getCloudinaryCredentials } from "@/lib/admin-settings";
import AdminSettingsDB from "@/models/AdminSettingsDB";

export const MAX_BRAND_LOGO_DATA_LENGTH = 900_000;

/** Accept only images uploaded to the platform's dedicated branding folder. */
export function managedBrandLogo(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com" ||
        url.port || url.username || url.password || url.search || url.hash) return null;
    const match = /^\/([a-zA-Z0-9_-]+)\/image\/upload\/(?:v\d+\/)?(conviteplus\/branding\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.png$/.exec(url.pathname);
    return match ? { cloudName: match[1], publicId: match[2], url: url.href } : null;
  } catch { return null; }
}

export function validBrandLogoData(data: unknown): data is string {
  if (typeof data !== "string" || data.length > MAX_BRAND_LOGO_DATA_LENGTH ||
      !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  const bytes = Buffer.from(data.slice("data:image/png;base64,".length), "base64");
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
      bytes.readUInt32BE(8) !== 13 || bytes.toString("ascii",12,16) !== "IHDR") return false;
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  return width > 0 && height > 0 && width <= 1024 && height <= 1024;
}

export async function readBrandLogo() {
  await dbConnect();
  const settings = await AdminSettingsDB.findOne({ key: "primary" }).select("brandLogoUrl").lean();
  return managedBrandLogo(settings?.brandLogoUrl)?.url ?? "";
}

export async function uploadBrandLogo(data: string) {
  if (!validBrandLogoData(data)) throw new Error("Imagem inválida.");
  const { sanitizeImage } = await import("@/lib/image-sanitizer");
  const clean = await sanitizeImage(Buffer.from(data.split(",")[1], "base64"), "image/png", 675_000, "png");
  const sanitizedData = "data:image/png;base64," + clean.bytes.toString("base64");
  const { cloudName, apiKey, apiSecret } = await getCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) throw new Error("Configure o Cloudinary antes de enviar uma logo.");
  const publicId = "conviteplus/branding/" + randomUUID();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHash("sha256").update("overwrite=false&public_id=" + publicId + "&timestamp=" + timestamp + apiSecret).digest("hex");
  const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(cloudName) + "/image/upload", {
    method: "POST",
    body: new URLSearchParams({ file: sanitizedData, overwrite: "false", public_id: publicId, timestamp, signature, api_key: apiKey }),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20000),
  });
  const result = await response.json() as { secure_url?: string; public_id?: string; resource_type?: string; format?: string };
  const asset = managedBrandLogo(result.secure_url);
  if (!response.ok || result.public_id !== publicId || result.resource_type !== "image" ||
      result.format !== "png" || asset?.publicId !== publicId || asset.cloudName !== cloudName) {
    throw new Error("Não foi possível enviar a logo ao Cloudinary.");
  }
  return asset.url;
}
