import sharp from "sharp";

export const IMAGE_INPUT_MAX_PIXELS = 24_000_000;
const types = new Map([["image/jpeg", "jpeg"], ["image/png", "png"], ["image/webp", "webp"]]);
export class InvalidImageError extends Error {}

/** Decode pixels before trusting an image. No source metadata is copied to output. */
export async function sanitizeImage(bytes: Buffer, mime: string, maxBytes: number, output?: "jpeg" | "png") {
  if (!bytes.length || bytes.length > maxBytes || !types.has(mime)) throw new InvalidImageError("Use uma imagem JPG, PNG ou WebP dentro do limite informado.");
  const expected = types.get(mime);
  const signature = expected === "jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : expected === "png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!signature) throw new InvalidImageError("O conteúdo da imagem não corresponde ao formato informado.");
  try {
    const input = sharp(bytes, { limitInputPixels: IMAGE_INPUT_MAX_PIXELS, failOn: "warning", animated: false });
    const metadata = await input.metadata();
    if (metadata.format !== expected || !metadata.width || !metadata.height || metadata.width * metadata.height > IMAGE_INPUT_MAX_PIXELS || (metadata.pages ?? 1) !== 1) throw new Error("Invalid image dimensions or animation");
    // Auto-orientation happens before metadata removal. Transparency is retained for PNG/WebP.
    const pipeline = input.rotate().resize({ width: 4096, height: 4096, fit: "inside", withoutEnlargement: true }).timeout({ seconds: 10 });
    const format = output ?? (expected === "jpeg" ? "jpeg" : expected === "png" ? "png" : "webp");
    const clean = await (format === "jpeg" ? pipeline.jpeg({ quality: 90, mozjpeg: true }) : format === "png" ? pipeline.png({ compressionLevel: 8 }) : pipeline.webp({ quality: 90 })).toBuffer();
    if (!clean.length || clean.length > maxBytes) throw new InvalidImageError("A imagem processada excede o limite. Escolha uma imagem menor.");
    return { bytes: clean, mime: "image/" + format, extension: format === "jpeg" ? "jpg" : format };
  } catch (error) {
    if (error instanceof InvalidImageError) throw error;
    throw new InvalidImageError("A imagem está inválida, danificada ou tem resolução excessiva.");
  }
}
