export const EVENT_IMAGE_FORMATS = "jpg,jpeg,png,webp";
export const EVENT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

// Canonical server-only upload parameters. Decoding and byte limits run before signing.
export function eventImageUploadParameters(folder: string, publicId: string, timestamp: number) {
 return { allowed_formats: EVENT_IMAGE_FORMATS, folder, overwrite: "false", public_id: publicId, timestamp: String(timestamp) };
}

type UploadResult = { secure_url?: unknown; resource_type?: unknown; public_id?: unknown; format?: unknown; bytes?: unknown };
export function validatedImageUpload(result: UploadResult, cloudName: string, folder: string, publicId: string, maxBytes = EVENT_IMAGE_MAX_BYTES): string | null {
 if (!result || typeof result !== "object" || result.resource_type !== "image" || result.public_id !== folder + "/" + publicId ||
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


/** New uploads have an immutable, server-chosen account/organization namespace. */
export function managedEventImage(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com" || url.port || url.username || url.password || url.search || url.hash) return null;
    const match = /^\/([a-zA-Z0-9_-]+)\/image\/upload\/(?:v\d+\/)?(conviteplus\/events\/(organization|admin)\/([a-f0-9]{24})\/(cover|rich-text)\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(jpg|jpeg|png|webp)$/.exec(url.pathname);
    return match ? { cloudName: match[1], publicId: match[2], ownerType: match[3], ownerId: match[4], kind: match[5], url: url.href } : null;
  } catch { return null; }
}

// Only exact, checked-in nested artwork paths are accepted as local images.
const bundledInvitationArtwork = new Set([
  "/invite-assets/natal.svg",
  "/invite-assets/infantil/princesa-real.svg",
  "/invite-assets/infantil/sereia-encantada.svg",
  "/invite-assets/infantil/jardim-das-fadas.svg",
  "/invite-assets/infantil/unicornio-magico.svg",
  "/invite-assets/infantil/fazendinha-musical.svg",
  "/invite-assets/infantil/galinha-pintadinha-quintal.svg",
  "/invite-assets/infantil/galinha-pintadinha-quintal.webp",
  "/invite-assets/infantil/galinha-pintadinha-bolo.svg",
  "/invite-assets/infantil/galinha-pintadinha-bolo.webp",
  "/invite-assets/infantil/spider-man-aventura.webp",
  "/invite-assets/colecao/arco-palaciano.svg",
  "/invite-assets/colecao/jardim-botanico.svg",
  "/invite-assets/colecao/colo-de-nuvem.svg",
  "/invite-assets/colecao/janela-do-quarto.svg",
  "/invite-assets/colecao/primeiro-capitulo.svg",
  "/invite-assets/colecao/dois-palpites.svg",
  "/invite-assets/colecao/envelope-surpresa.svg",
  "/invite-assets/colecao/dois-lados-da-historia.svg",
]);

/** Local catalogue assets are shared by client and server validation. */
export function isBundledEventCover(value: string) {
  return value === "/images/logo.png" || bundledInvitationArtwork.has(value) || /^\/invite-assets\/[a-z0-9-]+\.(?:jpg|png|webp)$/i.test(value);
}

/** Existing images stay displayable; new covers use uploads or the existing template hosts. */
export function allowedNewEventCover(value: unknown, previous?: unknown) {
  if (typeof value !== "string") return false;
  if (value === previous) return true;
  if (isBundledEventCover(value)) return true;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
    if (url.hostname === "images.unsplash.com") return true;
    if (url.hostname !== "res.cloudinary.com" || url.hash || url.pathname.includes("%") || /(?:\/|,)(?:f_(?:svg|svgz|html|pdf|eps|ps|raw)|[lu]_fetch:)/i.test(url.pathname)) return false;
    return /^\/[a-zA-Z0-9_-]+\/image\/upload\/.+\.(jpg|jpeg|png|webp|gif|avif)$/i.test(url.pathname);
  } catch { return false; }
}
