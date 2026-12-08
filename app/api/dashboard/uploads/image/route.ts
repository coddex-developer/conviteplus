import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { adminAuthorizationError } from "@/lib/admin-auth";
import { getCloudinaryCredentials } from "@/lib/admin-settings";
import { createHash, randomUUID } from "node:crypto";
import { eventImageUploadParameters } from "@/lib/cloudinary-upload-policy";
import { NextRequest, NextResponse } from "next/server";

const uploadFolder = "conviteplus/events";

async function handlePOST(request: NextRequest) {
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
    const parameters = eventImageUploadParameters(uploadFolder, publicId, timestamp);
    const signaturePayload = Object.entries(parameters).map(([key, value]) => key + "=" + value).join("&") + credentials.apiSecret;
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
      parameters,
    });
  } catch  {
    logApiError("/api/dashboard/uploads/image");
    return NextResponse.json(
      { message: "Não foi possível preparar o envio da imagem" },
      { status: 500 },
    );
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/dashboard/uploads/image", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
