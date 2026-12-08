import { withApiContract, logApiError } from "@/shared/http/contract";
import { createHash, randomUUID } from "node:crypto";
import { eventImageUploadParameters } from "@/lib/cloudinary-upload-policy";
import { NextRequest, NextResponse } from "next/server";
import { getCloudinaryCredentials } from "@/lib/admin-settings";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";

const uploadFolder = "conviteplus/events";

async function handlePOST(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();

  try {
    const credentials = await getCloudinaryCredentials();
    if (!credentials.cloudName || !credentials.apiKey || !credentials.apiSecret) {
      return NextResponse.json({
        message: "O envio de fotos ainda não foi configurado. Tente novamente mais tarde.",
      }, { status: 503 });
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = randomUUID();
    const parameters = eventImageUploadParameters(uploadFolder, publicId, timestamp);
    const signaturePayload = Object.entries(parameters).map(([key, value]) => key + "=" + value).join("&") + credentials.apiSecret;
    const signature = createHash("sha1").update(signaturePayload).digest("hex");
    return NextResponse.json({
      cloudName: credentials.cloudName,
      apiKey: credentials.apiKey,
      timestamp,
      folder: uploadFolder,
      publicId,
      signature,
      parameters,
    });
  } catch {
    logApiError("Erro ao preparar upload do organizador:");
    return NextResponse.json({ message: "Não foi possível preparar o envio da imagem." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/uploads/image", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
