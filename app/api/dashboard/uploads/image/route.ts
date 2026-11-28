import { adminAuthorizationError } from "@/lib/admin-auth";
import { getCloudinaryCredentials } from "@/lib/admin-settings";
import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const uploadFolder = "conviteplus/events";

export async function POST(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    const credentials = await getCloudinaryCredentials();
    if (!credentials.cloudName || !credentials.apiKey || !credentials.apiSecret) {
      return NextResponse.json(
        {
          message:
            "Configure Cloudinary em Dashboard > Configurações > Integrações antes de enviar imagens.",
        },
        { status: 503 },
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = randomUUID();
    const signaturePayload = `folder=${uploadFolder}&public_id=${publicId}&timestamp=${timestamp}${credentials.apiSecret}`;
    const signature = createHash("sha1")
      .update(signaturePayload)
      .digest("hex");
    return NextResponse.json({
      cloudName: credentials.cloudName,
      apiKey: credentials.apiKey,
      timestamp,
      folder: uploadFolder,
      publicId,
      signature,
    });
  } catch (error) {
    console.error("Erro ao preparar upload para o Cloudinary:", error);
    return NextResponse.json(
      { message: "Não foi possível preparar o envio da imagem" },
      { status: 500 },
    );
  }
}
