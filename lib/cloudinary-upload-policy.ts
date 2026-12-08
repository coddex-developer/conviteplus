export const EVENT_IMAGE_FORMATS = "jpg,jpeg,png,webp";
export const EVENT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

// Same canonical parameters on both sides of the direct upload.
// Cloudinary must additionally enforce its signed-preset file-size limit.
export function eventImageUploadParameters(folder: string, publicId: string, timestamp: number) {
 return { allowed_formats: EVENT_IMAGE_FORMATS, folder, overwrite: "false", public_id: publicId, timestamp: String(timestamp) };
}

type UploadResult = { secure_url?: unknown; resource_type?: unknown; public_id?: unknown; format?: unknown; bytes?: unknown };
export function validatedImageUpload(result: UploadResult, cloudName: string, folder: string, publicId: string, maxBytes = EVENT_IMAGE_MAX_BYTES): string | null {
 if (result.resource_type !== "image" || result.public_id !== folder + "/" + publicId ||
     typeof result.format !== "string" || !EVENT_IMAGE_FORMATS.split(",").includes(result.format) ||
     typeof result.bytes !== "number" || !Number.isSafeInteger(result.bytes) || result.bytes <= 0 || result.bytes > maxBytes ||
     typeof result.secure_url !== "string") return null;
 try {
  const url = new URL(result.secure_url);
  if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com" || url.port ||
      url.username || url.password || url.search || url.hash || url.pathname.includes("%")) return null;
  const expected = "/" + cloudName + "/image/upload/";
  if (!url.pathname.startsWith(expected)) return null;
  const asset = url.pathname.slice(expected.length).replace(/^v\d+\//, "");
  return asset === folder + "/" + publicId + "." + result.format ? url.href : null;
 } catch { return null; }
}
