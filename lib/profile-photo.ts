import { createHash, randomUUID } from "node:crypto";
import { getCloudinaryCredentials } from "@/lib/admin-settings";

export function managedProfilePhoto(url: unknown, userId: string) {
  if (typeof url !== "string" || !/^[a-f0-9]{24}$/i.test(userId)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com" || parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts[1] !== "image" || parts[2] !== "upload") return null;
    const asset = parts.slice(3);
    if (/^v\d+$/.test(asset[0] ?? "")) asset.shift();
    if (asset.length !== 4 || asset[0] !== "conviteplus" || asset[1] !== "profiles" || asset[2] !== userId || !/^[a-f0-9-]{36}\.jpe?g$/i.test(asset[3])) return null;
    return { cloudName: parts[0], publicId: asset.join("/").replace(/\.jpe?g$/i, "") };
  } catch { return null; }
}

export async function uploadProfilePhoto(userId: string, dataUrl: string) {
  if (!/^[a-f0-9]{24}$/i.test(userId) || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl) || dataUrl.length > 900000) throw new Error("Foto inválida.");
  const bytes = Buffer.from(dataUrl.split(",")[1], "base64");
  if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217) throw new Error("Foto inválida.");
  const { sanitizeImage } = await import("@/lib/image-sanitizer");
  const clean = await sanitizeImage(bytes, "image/jpeg", 675_000, "jpeg");
  const sanitizedData = "data:image/jpeg;base64," + clean.bytes.toString("base64");
  const credentials = await getCloudinaryCredentials();
  if (!credentials.cloudName || !credentials.apiKey || !credentials.apiSecret) throw new Error("Serviço de imagens indisponível.");
  const publicId = "conviteplus/profiles/" + userId + "/" + randomUUID();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHash("sha256").update("overwrite=false&public_id=" + publicId + "&timestamp=" + timestamp + credentials.apiSecret).digest("hex");
  const body = new URLSearchParams({ file: sanitizedData, public_id: publicId, overwrite: "false", timestamp, signature, api_key: credentials.apiKey });
  const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(credentials.cloudName) + "/image/upload", { method: "POST", body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20000) });
  const result = await response.json() as { secure_url?: string; resource_type?: string; public_id?: string };
  const asset = managedProfilePhoto(result.secure_url, userId);
  if (!response.ok || result.resource_type !== "image" || result.public_id !== publicId || asset?.publicId !== publicId || asset.cloudName !== credentials.cloudName || !result.secure_url) throw new Error("Não foi possível salvar a foto.");
  return result.secure_url;
}

export async function deleteProfilePhoto(userId: string, url: string) {
  const asset = managedProfilePhoto(url, userId);
  if (!asset) return;
  const credentials = await getCloudinaryCredentials();
  if (!credentials.cloudName || !credentials.apiKey || !credentials.apiSecret || credentials.cloudName !== asset.cloudName) throw new Error("Ambiente de imagens indisponível.");
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHash("sha256").update("invalidate=true&public_id=" + asset.publicId + "&timestamp=" + timestamp + credentials.apiSecret).digest("hex");
  const body = new URLSearchParams({ public_id: asset.publicId, timestamp, signature, invalidate: "true", api_key: credentials.apiKey });
  const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(asset.cloudName) + "/image/destroy", { method: "POST", body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
  const result = await response.json() as { result?: string };
  if (!response.ok || !["ok", "not found"].includes(result.result ?? "")) throw new Error("Não foi possível excluir a foto anterior.");
}
