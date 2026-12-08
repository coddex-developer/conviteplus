"use client";

const SERVER_IMAGE_LIMIT = 4 * 1024 * 1024;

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
