"use client";

const SERVER_IMAGE_LIMIT = 4 * 1024 * 1024;
const LOCAL_IMAGE_LIMIT = 5 * 1024 * 1024;

/** Decode a local raster directly: fetch(data:) is forbidden by the enforced CSP. */
export function localImageDataUrlToFile(dataUrl: string, basename: string): File {
  const invalid = () => new Error("A imagem salva neste navegador é inválida. Selecione JPG, PNG ou WebP novamente.");
  const header = /^data:image\/(jpeg|png|webp);base64,/.exec(dataUrl);
  if (!header) throw invalid();
  const encoded = dataUrl.slice(header[0].length);
  if (!encoded.length || encoded.length > Math.ceil(LOCAL_IMAGE_LIMIT / 3) * 4) {
    throw new Error("A imagem deve ter no máximo 5 MB e não pode estar vazia.");
  }
  if (encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw invalid();
  let binary: string;
  try { binary = atob(encoded); } catch { throw invalid(); }
  if (!binary.length || binary.length > LOCAL_IMAGE_LIMIT) throw invalid();
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const format = header[1];
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  const webp = String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
  if (!(format === "jpeg" ? jpeg : format === "png" ? png : webp)) throw invalid();
  return new File([bytes], basename + "." + (format === "jpeg" ? "jpg" : format), { type: "image/" + format });
}

/** Keep the existing 5 MB picker while fitting the default function ingress limit. */
export async function prepareImageForUpload(file: File): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) throw new Error("Escolha uma imagem JPG, PNG ou WebP de até 5 MB.");
  if (file.size <= SERVER_IMAGE_LIMIT) return file;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url; await image.decode();
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 24_000_000) throw new Error("Escolha uma imagem de até 24 megapixels.");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a imagem neste navegador.");
    for (const size of [4096, 3072, 2048]) {
      const ratio = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.9));
      if (blob && blob.size <= SERVER_IMAGE_LIMIT && blob.type === "image/webp") return new File([blob], "imagem.webp", { type: "image/webp" });
    }
    throw new Error("Escolha uma imagem menor para concluir o envio.");
  } finally { URL.revokeObjectURL(url); }
}
