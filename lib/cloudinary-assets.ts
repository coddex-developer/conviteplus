import { getCloudinaryCredentials } from "@/lib/admin-settings";
import { createHash } from "node:crypto";

const managedFolder = ["conviteplus", "events"];

function getManagedAsset(imageUrl: string) {
  try {
    const url = new URL(imageUrl);
    if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") {
      return null;
    }

    const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if (segments[1] !== "image" || segments[2] !== "upload") return null;

    const cloudName = segments[0];
    const assetSegments = segments.slice(3);
    if (assetSegments[0]?.match(/^v\d+$/)) assetSegments.shift();
    if (
      assetSegments.length !== 3 ||
      assetSegments[0] !== managedFolder[0] ||
      assetSegments[1] !== managedFolder[1]
    ) {
      return null;
    }

    const fileName = assetSegments[2];
    const publicId = fileName.replace(/\.[a-z0-9]{1,10}$/i, "");
    if (
      !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(
        publicId,
      )
    ) {
      return null;
    }

    return { cloudName, publicId: `${managedFolder.join("/")}/${publicId}` };
  } catch {
    return null;
  }
}

export async function deleteManagedCloudinaryImage(imageUrl: string) {
  const asset = getManagedAsset(imageUrl);
  if (!asset) return;

  const credentials = await getCloudinaryCredentials();
  if (
    !credentials.cloudName ||
    !credentials.apiKey ||
    !credentials.apiSecret
  ) {
    throw new Error(
      "Não foi possível excluir a imagem: configure as credenciais do Cloudinary usadas para armazená-la.",
    );
  }
  if (credentials.cloudName !== asset.cloudName) {
    throw new Error(
      "A imagem pertence a outro ambiente Cloudinary. Configure as credenciais do ambiente original antes de excluir o evento.",
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash("sha1")
    .update(
      `public_id=${asset.publicId}&timestamp=${timestamp}${credentials.apiSecret}`,
    )
    .digest("hex");
  const body = new URLSearchParams({
    api_key: credentials.apiKey,
    public_id: asset.publicId,
    timestamp: String(timestamp),
    signature,
  });

  let response: Response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(asset.cloudName)}/image/destroy`,
      {
        method: "POST",
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch {
    throw new Error(
      "Não foi possível conectar ao Cloudinary para excluir a imagem. Tente novamente.",
    );
  }

  let result: {
    result?: string;
    error?: { message?: string };
  };
  try {
    result = (await response.json()) as typeof result;
  } catch {
    throw new Error(
      "O Cloudinary retornou uma resposta inválida ao excluir a imagem.",
    );
  }

  if (
    response.ok &&
    (result.result === "ok" || result.result === "not found")
  ) {
    return;
  }

  const cloudinaryMessage = result.error?.message ?? "";
  if (/forbidden|missing permissions|actions\s*=\s*\["?delete/i.test(cloudinaryMessage)) {
    throw new Error(
      "O Cloudinary bloqueou a exclusão por falta de permissão. Peça ao administrador para liberar a permissão de exclusão para esta API Key.",
    );
  }
  throw new Error(
    cloudinaryMessage || "O Cloudinary não conseguiu excluir a imagem.",
  );
}
